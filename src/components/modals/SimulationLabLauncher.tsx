import React, { Suspense, lazy, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import type { GameModeId } from '../../types/game';

const SimulationLabModal = lazy(() =>
  import('./SimulationLabModal').then((module) => ({ default: module.SimulationLabModal }))
);

interface SimulationLabLauncherProps {
  initialMode: GameModeId;
  onDialogOpenChange: (isOpen: boolean) => void;
}

export const SimulationLabLauncher: React.FC<SimulationLabLauncherProps> = ({ initialMode, onDialogOpenChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const open = () => {
    setIsOpen(true);
    onDialogOpenChange(true);
  };
  const close = () => {
    setIsOpen(false);
    onDialogOpenChange(false);
  };

  return (
    <>
      <button
        type="button"
        data-testid="menu-simulation-lab-btn"
        onClick={open}
        className="aoh3-menu-btn w-full min-h-[44px] px-4 py-2 rounded-lg flex items-center justify-between gap-2 border-[#c89d54]/45 hover:border-[#e0bc78]/80 cursor-pointer"
      >
        <span className="flex items-center gap-2.5">
          <FlaskConical className="w-4 h-4 text-[#e0bc78] shrink-0" />
          <span className="text-sm font-semibold">Simülasyon Laboratuvarı</span>
        </span>
        <span className="text-[11px] text-[#e0bc78]">AI testleri</span>
      </button>
      {isOpen && (
        <Suspense fallback={null}>
          <SimulationLabModal isOpen initialMode={initialMode} onClose={close} />
        </Suspense>
      )}
    </>
  );
};
