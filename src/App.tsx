import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ChainState,
  GameMode,
  SeamTier,
  applyValidStitch,
  createInitialChainState,
  getChainWords,
  getLiveOverlapPreview,
  getUsedSeams,
  undoLastStitch,
} from './engine/gameLogic';
import {
  DICTIONARY_SET,
  getContinuationsForPrefix,
  getDailyPuzzleInfo,
  getPuzzleInfoByNumber,
  getRandomStarterWord,
} from './engine/dictionary';
import { soundEngine } from './lib/soundEngine';
import {
  PersistedArchiveRun,
  PlayerStats,
  ThemeMode,
  getInitialTheme,
  getSoundMuted,
  hasSeenTutorial,
  loadArchiveRuns,
  loadDailyRun,
  loadPlayerStats,
  markTutorialSeen,
  recordCompletedDailyStats,
  recordUnlimitedBestScore,
  saveArchiveRun,
  saveDailyRun,
  saveSoundMuted,
  saveTheme,
} from './lib/storage';
import {
  DailyCompletionSummary,
  leaderboardService,
} from './services/leaderboardService';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { ScoreBanner } from './components/ScoreBanner';
import { ChainCanvas } from './components/ChainCanvas';
import { StitchInput } from './components/StitchInput';
import { Toast, ToastMessage } from './components/Toast';
import { ResultsView } from './components/ResultsView';
import { StatsModal } from './components/StatsModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { ArchiveModal } from './components/ArchiveModal';
import { AdSlot } from './components/AdSlot';

export function App() {
  const dailyInfo = useMemo(() => getDailyPuzzleInfo(), []);

  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [muted, setMuted] = useState<boolean>(() => getSoundMuted());
  const [mode, setMode] = useState<GameMode>('daily');
  const [activeView, setActiveView] = useState<'home' | 'board' | 'results'>(
    'home'
  );

  const [dailyState, setDailyState] = useState<ChainState>(() => {
    const saved = loadDailyRun(dailyInfo.dateKey, dailyInfo.starterWord);
    if (saved) return saved.state;
    return createInitialChainState(dailyInfo.starterWord, 'daily');
  });

  const [archiveRuns, setArchiveRuns] = useState<
    Record<number, PersistedArchiveRun>
  >(() => loadArchiveRuns());
  const [activeArchivePuzzleNumber, setActiveArchivePuzzleNumber] = useState<
    number | null
  >(null);

  const [unlimitedState, setUnlimitedState] = useState<ChainState>(() =>
    createInitialChainState(
      getRandomStarterWord(dailyInfo.starterWord),
      'unlimited'
    )
  );

  const [stats, setStats] = useState<PlayerStats>(() => loadPlayerStats());
  const [inputValue, setInputValue] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [lastCommitEvent, setLastCommitEvent] = useState<{
    id: number;
    stitchIndex: number;
    points: number;
    tier: SeamTier;
    loopPoints: number;
  } | null>(null);

  const [completionSummary, setCompletionSummary] =
    useState<DailyCompletionSummary | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const resultsTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    soundEngine.setMuted(muted);
    saveSoundMuted(muted);
  }, [muted]);

  const activeArchiveInfo = useMemo(() => {
    if (activeArchivePuzzleNumber === null) return null;
    return getPuzzleInfoByNumber(activeArchivePuzzleNumber);
  }, [activeArchivePuzzleNumber]);

  const activeState: ChainState = useMemo(() => {
    if (mode === 'daily') return dailyState;
    if (mode === 'archive' && activeArchivePuzzleNumber !== null) {
      const info = getPuzzleInfoByNumber(activeArchivePuzzleNumber);
      const saved = archiveRuns[activeArchivePuzzleNumber];
      if (saved && saved.state.starterWord === info.starterWord) {
        return saved.state;
      }
      return createInitialChainState(info.starterWord, 'archive');
    }
    return unlimitedState;
  }, [
    activeArchivePuzzleNumber,
    archiveRuns,
    dailyState,
    mode,
    unlimitedState,
  ]);

  const activePuzzleNumber =
    mode === 'archive' && activeArchivePuzzleNumber !== null
      ? activeArchivePuzzleNumber
      : dailyInfo.puzzleNumber;

  const activeDateKey =
    mode === 'archive' && activeArchiveInfo
      ? activeArchiveInfo.dateKey
      : dailyInfo.dateKey;

  const archiveCompletedCount = useMemo(
    () =>
      Object.values(archiveRuns).filter(
        (r) =>
          r.puzzleNumber >= 1 &&
          r.puzzleNumber < dailyInfo.puzzleNumber &&
          r.state.isComplete
      ).length,
    [archiveRuns, dailyInfo.puzzleNumber]
  );

  useEffect(() => {
    if (!activeState.isComplete || mode === 'unlimited') return;
    let cancelled = false;
    void leaderboardService
      .submitDailyScore(activePuzzleNumber, activeState, {
        dateKey: activeDateKey,
        mode,
      })
      .then((submittedSummary) => {
        if (cancelled) return;
        if (submittedSummary) {
          setCompletionSummary(submittedSummary);
          return;
        }
        return leaderboardService
          .getDailySummary(activePuzzleNumber, activeState)
          .then((fallback) => {
            if (!cancelled) setCompletionSummary(fallback);
          });
      });
    return () => {
      cancelled = true;
    };
  }, [activeDateKey, activePuzzleNumber, activeState, mode]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
    };
  }, []);

  const setActiveState = useCallback(
    (next: ChainState) => {
      if (mode === 'daily') {
        setDailyState(next);
      } else if (
        mode === 'archive' &&
        activeArchivePuzzleNumber !== null &&
        activeArchiveInfo
      ) {
        const run: PersistedArchiveRun = {
          puzzleNumber: activeArchivePuzzleNumber,
          dateKey: activeArchiveInfo.dateKey,
          state: next,
        };
        saveArchiveRun(run);
        setArchiveRuns((prev) => ({
          ...prev,
          [activeArchivePuzzleNumber]: run,
        }));
      } else {
        setUnlimitedState(next);
      }
    },
    [activeArchiveInfo, activeArchivePuzzleNumber, mode]
  );

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'error') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 2800);
    },
    []
  );

  const words = useMemo(() => getChainWords(activeState), [activeState]);
  const usedSeams = useMemo(() => getUsedSeams(activeState), [activeState]);
  const prevWord = words[words.length - 1];

  const livePreview = useMemo(
    () =>
      getLiveOverlapPreview({
        prevWord,
        starterWord: activeState.starterWord,
        rawInput: inputValue,
        usedSeams,
        words,
        activeMultiplier: activeState.activeMultiplier,
        isFinalTurn: activeState.stitches.length === 4,
      }),
    [
      prevWord,
      activeState.starterWord,
      activeState.activeMultiplier,
      activeState.stitches.length,
      inputValue,
      usedSeams,
      words,
    ]
  );

  const triggerCelebrationConfetti = useCallback((isLoop: boolean) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    try {
      if (isLoop) {
        void confetti({
          particleCount: 65,
          spread: 70,
          origin: { y: 0.62 },
          colors: ['#D484A3', '#D69B3A', '#48A67A', '#866AD6', '#5FA4D6'],
        });
      } else {
        void confetti({
          particleCount: 38,
          spread: 55,
          origin: { y: 0.65 },
          colors: ['#D69B3A', '#E8B857', '#FAEBC6'],
        });
      }
    } catch {
      // Ignore canvas-confetti errors in headless environments
    }
  }, []);

  const handleSubmit = useCallback(() => {
    if (activeState.isComplete) return;

    const result = applyValidStitch(
      activeState,
      inputValue,
      DICTIONARY_SET,
      getContinuationsForPrefix
    );
    if (!result.ok) {
      soundEngine.playError();
      setShakeKey((k) => k + 1);
      showToast(result.message, 'error');
      return;
    }

    setInputValue('');
    setToast(null);
    const { nextState, stitch, loopBonus } = result;

    setLastCommitEvent({
      id: Date.now(),
      stitchIndex: nextState.stitches.length,
      points: stitch.points,
      tier: stitch.tier,
      loopPoints: loopBonus?.points ?? 0,
    });

    soundEngine.playStitchCommit(stitch.width);
    if (loopBonus?.closed) {
      soundEngine.playLoopClosed();
      triggerCelebrationConfetti(true);
    } else if (stitch.width >= 5) {
      triggerCelebrationConfetti(false);
    }

    setActiveState(nextState);

    if (mode === 'daily') {
      saveDailyRun({
        dateKey: dailyInfo.dateKey,
        puzzleNumber: dailyInfo.puzzleNumber,
        state: nextState,
        recordedInStats: nextState.isComplete,
      });

      if (nextState.isComplete) {
        const updatedStats = recordCompletedDailyStats(
          dailyInfo.dateKey,
          nextState
        );
        setStats(updatedStats);
      }
    } else if (mode === 'unlimited' && nextState.isComplete) {
      setStats(recordUnlimitedBestScore(nextState.totalScore));
    }

    if (nextState.isComplete) {
      if (mode === 'daily' || mode === 'archive') {
        void leaderboardService
          .submitDailyScore(activePuzzleNumber, nextState, {
            dateKey: activeDateKey,
            mode,
          })
          .then((summary) => {
            if (summary) {
              setCompletionSummary(summary);
            } else {
              void leaderboardService
                .getDailySummary(activePuzzleNumber, nextState)
                .then(setCompletionSummary);
            }
          });
      } else {
        void leaderboardService
          .getDailySummary(activePuzzleNumber, nextState)
          .then(setCompletionSummary);
      }

      if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
      resultsTimerRef.current = window.setTimeout(() => {
        setActiveView('results');
      }, 700);
    }
  }, [
    activeDateKey,
    activePuzzleNumber,
    activeState,
    dailyInfo.dateKey,
    dailyInfo.puzzleNumber,
    inputValue,
    mode,
    setActiveState,
    showToast,
    triggerCelebrationConfetti,
  ]);

  const handleUndo = useCallback(() => {
    const reverted = undoLastStitch(activeState, mode);
    if (!reverted) return;
    setActiveState(reverted);
    setInputValue('');
    setToast(null);

    if (mode === 'daily') {
      saveDailyRun({
        dateKey: dailyInfo.dateKey,
        puzzleNumber: dailyInfo.puzzleNumber,
        state: reverted,
        recordedInStats: false,
      });
    }
  }, [
    activeState,
    dailyInfo.dateKey,
    dailyInfo.puzzleNumber,
    mode,
    setActiveState,
  ]);

  const maybeShowFirstTutorial = useCallback(() => {
    if (!hasSeenTutorial()) {
      setShowHelp(true);
    }
  }, []);

  const handleGoHome = useCallback(() => {
    if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
    setActiveView('home');
    setInputValue('');
    setToast(null);
  }, []);

  const handlePlayDaily = useCallback(() => {
    if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
    setMode('daily');
    setActiveView('board');
    setInputValue('');
    setToast(null);
    maybeShowFirstTutorial();
  }, [maybeShowFirstTutorial]);

  const handleViewDailyResults = useCallback(async () => {
    if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
    setMode('daily');
    setActiveView('results');
    const summary = await leaderboardService.getDailySummary(
      dailyInfo.puzzleNumber,
      dailyState
    );
    setCompletionSummary(summary);
  }, [dailyInfo.puzzleNumber, dailyState]);

  const handleBackToDailyFromResults = useCallback(() => {
    if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
    if (mode === 'daily') {
      setActiveView('home');
    } else {
      setMode('daily');
      setActiveView(dailyState.isComplete ? 'board' : 'board');
    }
    setInputValue('');
    setToast(null);
  }, [dailyState.isComplete, mode]);

  const handleSelectArchivePuzzle = useCallback(
    (puzzleNumber: number) => {
      if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
      setActiveArchivePuzzleNumber(puzzleNumber);
      setMode('archive');
      setActiveView('board');
      setInputValue('');
      setToast(null);
      setShowArchive(false);
      maybeShowFirstTutorial();
    },
    [maybeShowFirstTutorial]
  );

  const handleStartUnlimited = useCallback(() => {
    if (resultsTimerRef.current) window.clearTimeout(resultsTimerRef.current);
    setUnlimitedState(
      createInitialChainState(
        getRandomStarterWord(activeState.starterWord),
        'unlimited'
      )
    );
    setMode('unlimited');
    setActiveView('board');
    setInputValue('');
    setToast(null);
    maybeShowFirstTutorial();
  }, [activeState.starterWord, maybeShowFirstTutorial]);

  const handleResetUnlimited = useCallback(() => {
    if (mode !== 'unlimited') return;
    setUnlimitedState(
      createInitialChainState(unlimitedState.starterWord, 'unlimited')
    );
    setInputValue('');
    setToast(null);
  }, [mode, unlimitedState.starterWord]);

  const handleOpenResults = useCallback(async () => {
    setActiveView('results');
    const summary = await leaderboardService.getDailySummary(
      activePuzzleNumber,
      activeState
    );
    setCompletionSummary(summary);
  }, [activePuzzleNumber, activeState]);

  return (
    <div className="min-h-[100dvh] w-full bg-canvas text-ink theme-transition flex flex-col">
      <main className="w-full max-w-[480px] mx-auto px-4 pt-2 pb-6 flex-1 flex flex-col gap-3">
        <Header
          activeView={activeView}
          mode={mode}
          puzzleNumber={activePuzzleNumber}
          theme={theme}
          muted={muted}
          onToggleTheme={() =>
            setTheme((t) => (t === 'light' ? 'dark' : 'light'))
          }
          onToggleMute={() => setMuted((m) => !m)}
          onGoHome={handleGoHome}
          onOpenArchive={() => setShowArchive(true)}
          onOpenStats={() => setShowStats(true)}
          onOpenHelp={() => setShowHelp(true)}
        />

        {activeView === 'home' ? (
          <HomeView
            puzzleNumber={dailyInfo.puzzleNumber}
            dateKey={dailyInfo.dateKey}
            dailyState={dailyState}
            stats={stats}
            archiveCompletedCount={archiveCompletedCount}
            onPlayDaily={handlePlayDaily}
            onViewDailyResults={() => void handleViewDailyResults()}
            onPlayUnlimited={handleStartUnlimited}
            onOpenArchive={() => setShowArchive(true)}
            onOpenStats={() => setShowStats(true)}
            onOpenHelp={() => setShowHelp(true)}
          />
        ) : activeView === 'results' && activeState.isComplete ? (
          <ResultsView
            chainState={activeState}
            mode={mode}
            puzzleNumber={activePuzzleNumber}
            summary={completionSummary}
            stats={stats}
            onBackToBoard={() => setActiveView('board')}
            onBackToDaily={handleBackToDailyFromResults}
            onOpenArchive={() => setShowArchive(true)}
            onPlayUnlimited={handleStartUnlimited}
          />
        ) : (
          <>
            <ScoreBanner chainState={activeState} />

            <ChainCanvas
              chainState={activeState}
              livePreview={livePreview}
              lastCommitEvent={lastCommitEvent}
            />

            <div
              className={`flex flex-col gap-1.5 ${
                activeState.isComplete
                  ? 'pt-1'
                  : 'mt-auto pt-2 pb-1 sticky bottom-0 z-20 bg-canvas/95 backdrop-blur-xs'
              }`}
            >
              {!activeState.isComplete && <Toast toast={toast} />}
              <StitchInput
                value={inputValue}
                chainState={activeState}
                mode={mode}
                livePreview={livePreview}
                shakeKey={shakeKey}
                onChange={setInputValue}
                onSubmit={handleSubmit}
                onUndo={handleUndo}
                onResetUnlimited={handleResetUnlimited}
                onOpenResults={() => void handleOpenResults()}
                onOpenArchive={() => setShowArchive(true)}
                onRequestUnlimited={handleStartUnlimited}
              />
            </div>

            <AdSlot placement="footer" className="mt-2" />
          </>
        )}
      </main>

      <ArchiveModal
        isOpen={showArchive}
        onClose={() => setShowArchive(false)}
        todayPuzzleNumber={dailyInfo.puzzleNumber}
        archiveRuns={archiveRuns}
        activeArchivePuzzleNumber={
          mode === 'archive' ? activeArchivePuzzleNumber : null
        }
        onSelectPuzzle={handleSelectArchivePuzzle}
      />

      <StatsModal
        isOpen={showStats}
        onClose={() => setShowStats(false)}
        stats={stats}
      />

      <HowToPlayModal
        isOpen={showHelp}
        onClose={() => {
          markTutorialSeen();
          setShowHelp(false);
        }}
      />
    </div>
  );
}

export default App;
