import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { AssessmentMode } from '@/types/assessment';
import { ClipboardCheck, Activity, RefreshCw, ArrowRight, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BaselineSessionPicker } from './BaselineSessionPicker';

interface ModeSelectionProps {
  onSelect: (mode: AssessmentMode, baselineSessionId?: string, patientCode?: string) => void;
}

const MODES: {
  id: AssessmentMode;
  title: string;
  description: string;
  Icon: React.ElementType;
  border: string;
  iconBg: string;
  iconColor: string;
}[] = [
  {
    id: 'assessment',
    title: 'Assessment Mode',
    description: 'Establish a baseline. No hints or assistance.',
    Icon: ClipboardCheck,
    border: 'border-primary hover:bg-primary/5',
    iconBg: 'bg-primary/10',
    iconColor: 'text-primary',
  },
  {
    id: 'rehabilitation',
    title: 'Rehabilitation Mode',
    description: 'Guided practice with cues, until the skill sticks.',
    Icon: Activity,
    border: 'border-chart-1 hover:bg-chart-1/5',
    iconBg: 'bg-chart-1/10',
    iconColor: 'text-chart-1',
  },
  {
    id: 'reassessment',
    title: 'Reassessment Mode',
    description: 'Measure change with alternate task content.',
    Icon: RefreshCw,
    border: 'border-chart-2 hover:bg-chart-2/5',
    iconBg: 'bg-chart-2/10',
    iconColor: 'text-chart-2',
  },
];

function generatePatientCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'P-' + Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export const ModeSelection: React.FC<ModeSelectionProps> = ({ onSelect }) => {
  const [step, setStep] = useState<'enter-code' | 'pick-mode' | 'pick-baseline'>('enter-code');
  const [patientCode, setPatientCode] = useState(() => generatePatientCode());

  const handleModeClick = (id: AssessmentMode) => {
    if (id === 'rehabilitation') {
      setStep('pick-baseline');
    } else {
      onSelect(id, undefined, patientCode || undefined);
    }
  };

  if (step === 'pick-baseline') {
    return (
      <BaselineSessionPicker
        patientCode={patientCode || undefined}
        onConfirm={(bsid) => onSelect('rehabilitation', bsid ?? undefined, patientCode || undefined)}
        onCancel={() => setStep('pick-mode')}
      />
    );
  }

  if (step === 'enter-code') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-subtle p-4">
        <div className="w-full max-w-lg">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
              <User className="h-7 w-7 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">Patient Code</h1>
            <p className="text-muted-foreground text-sm">
              A random code has been generated for this patient. Keep it or type your own.
              The code links sessions so the baseline picker shows only this patient's history.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-6 space-y-4">
            <div>
              <label htmlFor="patient-code-input" className="block text-sm font-medium text-foreground mb-1.5">
                Patient code
              </label>
              <input
                id="patient-code-input"
                data-testid="patient-code-input"
                type="text"
                value={patientCode}
                onChange={(e) => setPatientCode(e.target.value.toUpperCase())}
                placeholder="Patient code"
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono tracking-widest placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40"
                maxLength={20}
                autoComplete="off"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                data-testid="patient-code-continue"
                className="flex-1"
                onClick={() => setStep('pick-mode')}
              >
                Continue
              </Button>
              <Button
                variant="outline"
                data-testid="patient-code-skip"
                onClick={() => {
                  setPatientCode('');
                  setStep('pick-mode');
                }}
              >
                Skip
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-subtle p-4">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-foreground mb-2">Select Assessment Mode</h1>
          <p className="text-muted-foreground">Choose the mode that matches the clinical context.</p>
          {patientCode && (
            <p className="mt-2 text-sm text-muted-foreground">
              Patient: <span className="font-mono font-semibold text-foreground">{patientCode}</span>
              {' '}
              <button
                className="text-xs text-primary underline-offset-2 hover:underline"
                onClick={() => setStep('enter-code')}
              >
                change
              </button>
            </p>
          )}
        </div>

        <div className="space-y-3">
          {MODES.map(({ id, title, description, Icon, border, iconBg, iconColor }) => (
            <button
              key={id}
              data-testid={`mode-btn-${id}`}
              onClick={() => handleModeClick(id)}
              className={cn(
                'w-full flex items-center gap-4 rounded-xl border-2 bg-card p-5 text-left transition-all active:scale-[0.99]',
                border,
              )}
            >
              <div className={cn('flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl', iconBg)}>
                <Icon className={cn('h-6 w-6', iconColor)} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-foreground">{title}</div>
                <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
              </div>
              <ArrowRight className="h-5 w-5 text-muted-foreground flex-shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
