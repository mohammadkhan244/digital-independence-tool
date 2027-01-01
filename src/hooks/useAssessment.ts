import { useState, useCallback, useRef, useEffect } from 'react';
import {
  AssessmentSession,
  ModuleResult,
  StepResult,
  Score,
  CueLevel,
  ErrorType,
  DifficultyMode,
  AssessmentMode,
  EyeTrackingEvent,
  PerformanceAnalytics,
} from '@/types/assessment';
import { eadlModules } from '@/data/modules';
import {
  loadSavedProgress,
  saveProgress,
  clearProgress,
  hasSavedProgress,
  saveResults,
  loadResults,
  saveLastPatientCode,
} from './useAssessmentPersistence';

const ASSESSMENT_VERSION = '1.0.0';

// Pure analytics computation — exported so Dashboard can call it on any session
export function computeAnalytics(session: AssessmentSession | null): PerformanceAnalytics | null {
  if (!session) return null;

  let totalTime = 0;
  let totalMisclicks = 0;
  let totalBacktracks = 0;
  let abandonedSteps = 0;
  let compositeScore = 0;
  let maxPossibleScore = 0;
  let totalPatientOverrides = 0;
  const errorProfile: Record<ErrorType, number> = {
    navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0,
  };
  const moduleScores: PerformanceAnalytics['moduleScores'] = [];

  session.moduleResults.forEach(result => {
    const moduleDef = eadlModules.find(m => m.id === result.moduleId);
    totalTime += result.totalTime;

    result.stepResults.forEach(step => {
      totalMisclicks += step.misclicks;
      totalBacktracks += step.backtracks;
      if (step.abandoned) abandonedSteps++;
      if (step.patientOverrideUsed) totalPatientOverrides++;
      step.errors.forEach(e => errorProfile[e]++);
      if (step.score !== 'N/A') {
        compositeScore += step.cueLevel ?? (step.score as number);
        maxPossibleScore += 3;
      }
    });

    const cueBreakdown = result.stepResults.map(step => {
      const stepDef = moduleDef?.steps.find(s => s.id === step.stepId);
      const cl = step.cueLevel ?? null;
      return {
        stepId: step.stepId,
        stepLabel: stepDef?.shortLabel ?? stepDef?.instruction ?? step.stepId,
        cueLevel: cl,
        cueLabel: step.cueLabel ?? null,
        completed: cl !== null ? cl > 0 : step.score !== 0,
        patientOverrideUsed: step.patientOverrideUsed ?? false,
        wrongScreensCount: step.wrongScreensVisited?.length ?? 0,
        wrongScreensVisited: step.wrongScreensVisited ?? [],
      };
    });

    moduleScores.push({
      moduleId: result.moduleId,
      moduleName: moduleDef?.name || result.moduleId,
      score: result.subtotalScore,
      maxScore: result.maxPossibleScore,
      percentage: result.maxPossibleScore > 0
        ? (result.subtotalScore / result.maxPossibleScore) * 100
        : 0,
      cueBreakdown,
    });
  });

  const totalSteps = session.moduleResults.reduce((sum, m) => sum + m.stepResults.length, 0);

  return {
    totalAssessmentTime: totalTime,
    totalMisclicks,
    totalBacktracks,
    abandonedSteps,
    averageTimePerStep: totalSteps > 0 ? totalTime / totalSteps : 0,
    errorProfile,
    compositeScore,
    maxPossibleScore,
    scorePercentage: maxPossibleScore > 0 ? (compositeScore / maxPossibleScore) * 100 : 0,
    totalPatientOverrides,
    moduleScores,
  };
}

const generateId = () => Math.random().toString(36).substring(2, 15);

const createEmptyStepResult = (stepId: string): StepResult => ({
  stepId,
  score: 'N/A',
  automatedScore: 'N/A',
  overridden: false,
  timeToFirstInteraction: null,
  timeToCompletion: null,
  misclicks: 0,
  backtracks: 0,
  abandoned: false,
  errors: [],
  timestamp: Date.now(),
});

/** Pure adaptive-difficulty decision — exported for unit testing. */
export function computeNewDifficultyMode(
  currentMode: DifficultyMode,
  assessmentMode: string,
  adaptiveModeEnabled: boolean,
  moduleResult: ModuleResult,
): DifficultyMode {
  if (!adaptiveModeEnabled) return currentMode;
  if (assessmentMode !== 'rehabilitation') return currentMode;
  const totalErrors = Object.values(moduleResult.errorsByType).reduce((a, b) => a + b, 0);
  if (moduleResult.independentStepsPercentage >= 80 && totalErrors <= 2) return 'complex';
  return currentMode;
}

export const useAssessment = () => {
  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  // Expose setter so resetAssessment can prevent the resume-prompt useEffect
  // from re-firing after a deliberate clear (vs. an accidental exit)
  const [savedProgressExists, setSavedProgressExists] = useState(() => hasSavedProgress());
  const [hasLoaded, setHasLoaded] = useState(false);
  const [currentStepStartTime, setCurrentStepStartTime] = useState<number | null>(null);
  const [firstInteractionRecorded, setFirstInteractionRecorded] = useState(false);
  
  const eyeTrackingEvents = useRef<EyeTrackingEvent[]>([]);
  const stepMisclicks = useRef(0);
  const stepBacktracks = useRef(0);
  const stepErrors = useRef<ErrorType[]>([]);
  const stepWrongScreens = useRef<string[]>([]);
  const stepBackNavs = useRef(0);
  const [currentStepMisclicks, setCurrentStepMisclicks] = useState(0);
  const [currentWrongScreenCount, setCurrentWrongScreenCount] = useState(0);

  // Initialize a new assessment session
  const startAssessment = useCallback((adaptiveMode: boolean = true, eyeTracking: boolean = false, startModuleIndex: number = 0, assessmentMode: AssessmentMode = 'assessment', baselineSessionId?: string, patientCode?: string) => {
    clearProgress();
    const newSession: AssessmentSession = {
      id: generateId(),
      participantId: `P-${Date.now()}`,
      startTime: Date.now(),
      currentModuleIndex: startModuleIndex,
      currentStepIndex: 0,
      difficultyMode: 'simple',
      adaptiveModeEnabled: adaptiveMode,
      eyeTrackingEnabled: eyeTracking,
      assessmentMode,
      moduleResults: [],
      version: ASSESSMENT_VERSION,
      baselineSessionId,
      patientCode: patientCode || undefined,
    };
    
    setSession(newSession);
    setIsRunning(true);
    setCurrentStepStartTime(Date.now());
    setFirstInteractionRecorded(false);
    stepMisclicks.current = 0;
    stepBacktracks.current = 0;
    stepErrors.current = [];

    // Log eye tracking event
    if (eyeTracking) {
      eyeTrackingEvents.current.push({
        type: 'task_start',
        timestamp: Date.now(),
        moduleId: eadlModules[0].id,
        stepId: eadlModules[0].steps[0].id,
      });
    }

    saveProgress(newSession);
    if (patientCode) saveLastPatientCode(patientCode);

    return newSession;
  }, []);

  // Record user interaction (first touch/click)
  const recordInteraction = useCallback(() => {
    if (!firstInteractionRecorded && currentStepStartTime) {
      setFirstInteractionRecorded(true);
    }
  }, [firstInteractionRecorded, currentStepStartTime]);

  // Record a misclick
  const recordMisclick = useCallback((errorType?: ErrorType) => {
    stepMisclicks.current += 1;
    setCurrentStepMisclicks(prev => prev + 1);
    if (errorType) {
      stepErrors.current.push(errorType);
    }
  }, []);

  // Record a wrong-screen navigation (counts as navigation error + misclick)
  const recordWrongScreenNav = useCallback((screenName: string) => {
    stepWrongScreens.current.push(screenName);
    stepMisclicks.current += 1;
    setCurrentStepMisclicks(prev => prev + 1);
    setCurrentWrongScreenCount(prev => prev + 1);
    stepErrors.current.push('navigation');
  }, []);

  // Record a back navigation from a wrong screen (recovery, not an error)
  const recordGoBack = useCallback(() => {
    stepBackNavs.current += 1;
  }, []);

  // Record a backtrack
  const recordBacktrack = useCallback(() => {
    stepBacktracks.current += 1;
  }, []);

  // Complete the current step
  const completeStep = useCallback((automatedScore: Score, manualOverride?: Score, cueLevel?: CueLevel, cueLabel?: string, patientOverrideUsed?: boolean, abandoned?: boolean) => {
    if (!session || !currentStepStartTime) return;

    const currentModule = eadlModules[session.currentModuleIndex];
    const currentStep = currentModule.steps[session.currentStepIndex];

    const timeToCompletion = Date.now() - currentStepStartTime;
    const timeToFirstInteraction = firstInteractionRecorded
      ? Math.min(timeToCompletion, 5000) // Cap at 5 seconds for demo
      : null;

    const stepResult: StepResult = {
      stepId: currentStep.id,
      score: manualOverride ?? automatedScore,
      automatedScore,
      overridden: manualOverride !== undefined && manualOverride !== automatedScore,
      timeToFirstInteraction,
      timeToCompletion,
      misclicks: stepMisclicks.current,
      backtracks: stepBacktracks.current,
      abandoned: abandoned ?? false,
      errors: [...stepErrors.current],
      timestamp: Date.now(),
      cueLevel,
      cueLabel,
      patientOverrideUsed: patientOverrideUsed ?? false,
      wrongScreensVisited: [...stepWrongScreens.current],
      backNavigations: stepBackNavs.current,
    };

    // Update or create module result
    const existingModuleResult = session.moduleResults.find(
      m => m.moduleId === currentModule.id
    );

    let updatedModuleResults: ModuleResult[];
    
    if (existingModuleResult) {
      updatedModuleResults = session.moduleResults.map(m => 
        m.moduleId === currentModule.id
          ? { ...m, stepResults: [...m.stepResults, stepResult] }
          : m
      );
    } else {
      const newModuleResult: ModuleResult = {
        moduleId: currentModule.id,
        difficultyMode: session.difficultyMode,
        stepResults: [stepResult],
        openEndedResponse: '',
        totalTime: 0,
        startTime: currentStepStartTime,
        endTime: 0,
        errorsByType: { navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0 },
        subtotalScore: 0,
        maxPossibleScore: currentModule.steps.length * 3,
        independentStepsPercentage: 0,
      };
      updatedModuleResults = [...session.moduleResults, newModuleResult];
    }

    // Move to next step or module
    const isLastStep = session.currentStepIndex >= currentModule.steps.length - 1;

    // Determine if ALL modules will be completed after this step
    const completedModuleIdsAfterThis = new Set([
      ...updatedModuleResults
        .filter(m => {
          const def = eadlModules.find(d => d.id === m.moduleId);
          return def && m.stepResults.length >= def.steps.length;
        })
        .map(m => m.moduleId),
      currentModule.id,
    ]);
    const isLastModule = completedModuleIdsAfterThis.size >= eadlModules.length;

    let newModuleIndex = session.currentModuleIndex;
    let newStepIndex = session.currentStepIndex + 1;

    if (isLastStep) {
      // Calculate module totals before moving on
      const moduleResult = updatedModuleResults.find(m => m.moduleId === currentModule.id)!;
      const totalScore = moduleResult.stepResults.reduce((sum, s) => {
        if (s.score === 'N/A') return sum;
        return sum + (s.cueLevel ?? (s.score as number));
      }, 0);
      const scoredSteps = moduleResult.stepResults.filter(s => s.score !== 'N/A');
      const independentSteps = moduleResult.stepResults.filter(s => s.score === 2).length;

      const errorCounts: Record<ErrorType, number> = {
        navigation: 0, targeting: 0, sequencing: 0, attention: 0, abandonment: 0
      };
      moduleResult.stepResults.forEach(s => {
        s.errors.forEach(e => errorCounts[e]++);
        if (s.abandoned) errorCounts.abandonment++;
      });

      updatedModuleResults = updatedModuleResults.map(m =>
        m.moduleId === currentModule.id
          ? {
              ...m,
              endTime: Date.now(),
              totalTime: Date.now() - m.startTime,
              subtotalScore: totalScore,
              independentStepsPercentage: scoredSteps.length > 0
                ? (independentSteps / scoredSteps.length) * 100
                : 0,
              errorsByType: errorCounts,
            }
          : m
      );

      if (!isLastModule) {
        // Find the first uncompleted module (non-sequential support)
        const nextIdx = eadlModules.findIndex(m => !completedModuleIdsAfterThis.has(m.id));
        newModuleIndex = nextIdx >= 0 ? nextIdx : session.currentModuleIndex;
        newStepIndex = 0;
      }
    }

    // Adaptive difficulty — computed before building updatedSession so the
    // single setSession call captures the new mode (fixes Bug B).
    let newDifficultyMode = session.difficultyMode;
    if (isLastStep && !isLastModule) {
      const finishedModule = updatedModuleResults.find(m => m.moduleId === currentModule.id)!;
      newDifficultyMode = computeNewDifficultyMode(
        session.difficultyMode,
        session.assessmentMode ?? 'assessment',
        session.adaptiveModeEnabled,
        finishedModule,
      );
    }

    const updatedSession: AssessmentSession = {
      ...session,
      difficultyMode: newDifficultyMode,
      moduleResults: updatedModuleResults,
      currentModuleIndex: newModuleIndex,
      currentStepIndex: newStepIndex,
      endTime: isLastStep && isLastModule ? Date.now() : undefined,
    };

    setSession(updatedSession);
    setCurrentStepStartTime(Date.now());
    setFirstInteractionRecorded(false);
    stepMisclicks.current = 0;
    stepBacktracks.current = 0;
    stepErrors.current = [];
    stepWrongScreens.current = [];
    stepBackNavs.current = 0;
    setCurrentStepMisclicks(0);
    setCurrentWrongScreenCount(0);

    if (isLastStep && isLastModule) {
      clearProgress();
      saveResults(updatedSession); // persist for dashboard; open-ended response added later
    } else {
      saveProgress(updatedSession);
    }

    // Log eye tracking event
    if (session.eyeTrackingEnabled) {
      eyeTrackingEvents.current.push({
        type: 'step_complete',
        timestamp: Date.now(),
        moduleId: currentModule.id,
        stepId: currentStep.id,
      });
    }

    if (isLastStep && isLastModule) {
      setIsRunning(false);
    }

    return updatedSession;
  }, [session, currentStepStartTime, firstInteractionRecorded]);

  // Abandon current step (timeout) — records as Unable (cue level 0)
  const abandonStep = useCallback(() => {
    if (!session) return;

    stepErrors.current.push('abandonment');
    completeStep(0, undefined, 0, 'Unable');
  }, [session, completeStep]);

  // Set open-ended response for a specific module (pass the moduleId explicitly so
  // non-sequential completion doesn't accidentally write to the wrong module)
  const setOpenEndedResponse = useCallback((moduleId: string, response: string) => {
    if (!session) return;

    setSession(prev => {
      if (!prev) return null;

      const updatedResults = prev.moduleResults.map(m =>
        m.moduleId === moduleId
          ? { ...m, openEndedResponse: response }
          : m
      );

      const updated = { ...prev, moduleResults: updatedResults };
      // Completed sessions (endTime set) live in the results key, not the progress key
      if (prev.endTime) {
        saveResults(updated);
      } else {
        saveProgress(updated);
      }
      return updated;
    });
  }, [session]);

  // Force difficulty mode (clinician override)
  const setDifficultyMode = useCallback((mode: DifficultyMode) => {
    setSession(prev => {
      if (!prev) return null;
      const updated = { ...prev, difficultyMode: mode };
      saveProgress(updated);
      return updated;
    });
  }, []);

  // Get current module and step
  const getCurrentContext = useCallback(() => {
    if (!session) return null;
    
    const module = eadlModules[session.currentModuleIndex];
    const step = module?.steps[session.currentStepIndex];
    
    return { module, step, stepIndex: session.currentStepIndex };
  }, [session]);

  // Delegates to the exported pure function so the hook stays thin
  const getAnalytics = useCallback(() => computeAnalytics(session), [session]);

  // Jump to a specific module (supports non-sequential access)
  const jumpToModule = useCallback((index: number) => {
    setSession(prev => {
      if (!prev) return null;
      const updated = { ...prev, currentModuleIndex: index, currentStepIndex: 0 };
      saveProgress(updated);
      return updated;
    });
    setCurrentStepStartTime(Date.now());
    setFirstInteractionRecorded(false);
    stepMisclicks.current = 0;
    stepBacktracks.current = 0;
    stepErrors.current = [];
    stepWrongScreens.current = [];
    stepBackNavs.current = 0;
    setCurrentStepMisclicks(0);
    setCurrentWrongScreenCount(0);
  }, []);

  // Reset in-progress state for a new session; completed history in eadl_all_sessions is never touched
  const resetAssessment = useCallback(() => {
    clearProgress();
    setSession(null);
    setIsRunning(false);
    setCurrentStepStartTime(null);
    setFirstInteractionRecorded(false);
    setSavedProgressExists(false);
    stepMisclicks.current = 0;
    stepBacktracks.current = 0;
    stepErrors.current = [];
    stepWrongScreens.current = [];
    stepBackNavs.current = 0;
    setCurrentStepMisclicks(0);
    setCurrentWrongScreenCount(0);
    eyeTrackingEvents.current = [];
  }, []);

  // Export data as CSV
  const exportCSV = useCallback(() => {
    if (!session) return '';

    const rows: string[] = [];
    rows.push('Module,Step,Score,AutomatedScore,Overridden,TimeToCompletion,Misclicks,Backtracks,Abandoned,Errors');

    session.moduleResults.forEach(result => {
      const moduleDef = eadlModules.find(m => m.id === result.moduleId);
      
      result.stepResults.forEach(step => {
        rows.push([
          moduleDef?.name || result.moduleId,
          step.stepId,
          step.score,
          step.automatedScore,
          step.overridden,
          step.timeToCompletion,
          step.misclicks,
          step.backtracks,
          step.abandoned,
          step.errors.join(';'),
        ].join(','));
      });
    });

    return rows.join('\n');
  }, [session]);

  // Export eye tracking AOI map
  const exportAOIMap = useCallback(() => {
    // This would be populated with actual AOI regions from the UI
    const aoiMap = {
      version: ASSESSMENT_VERSION,
      regions: [] as unknown[],
      events: eyeTrackingEvents.current,
    };
    return JSON.stringify(aoiMap, null, 2);
  }, []);

  // Load session from storage on mount.
  // In-progress sessions come from the progress key; completed sessions (for
  // the dashboard) fall back to the results key.
  useEffect(() => {
    const saved = loadSavedProgress() ?? loadResults();
    if (saved) {
      setSession(saved);
      if (!saved.endTime) {
        setIsRunning(true);
        setCurrentStepStartTime(Date.now());
      }
    }
    setHasLoaded(true);
  }, []);

  return {
    session,
    isRunning,
    hasLoaded,
    savedProgressExists,
    currentStepMisclicks,
    currentWrongScreenCount,
    clearProgress,
    resetAssessment,
    startAssessment,
    completeStep,
    abandonStep,
    recordInteraction,
    recordMisclick,
    recordWrongScreenNav,
    recordGoBack,
    recordBacktrack,
    jumpToModule,
    setOpenEndedResponse,
    setDifficultyMode,
    getCurrentContext,
    getAnalytics,
    exportCSV,
    exportAOIMap,
  };
};
