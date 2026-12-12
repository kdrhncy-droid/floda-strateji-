import React from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';

interface StrategicRecommendationStripProps {
  testId: string;
  title: string;
  reason: string;
  onClick: () => void;
}

export const StrategicRecommendationStrip: React.FC<StrategicRecommendationStripProps> = ({
  testId,
  title,
  reason,
  onClick,
}) => (
  <button type="button" data-testid={testId} onClick={onClick} className="w-full rounded-xl bg-[#211910] border border-[#e0b86e]/55 px-2.5 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[#2b2116]">
    <span className="min-w-0 text-[10px] text-[#c5b79e] truncate"><strong className="text-[#e0b86e] inline-flex items-center gap-1"><Sparkles className="w-3 h-3" />{title}</strong> · {reason}</span>
    <ChevronRight className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
  </button>
);
