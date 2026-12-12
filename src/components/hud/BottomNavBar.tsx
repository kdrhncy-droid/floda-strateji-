import React from 'react';
import { BottomDrawerTab } from '../../types/game';
import { HOI4_HYBRID_PROFILE_ID, MODERN_UI_PROFILE_ID } from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import { ModernLeftCommandRail } from './ModernLeftCommandRail';

interface BottomNavBarProps {
  activeTab: BottomDrawerTab;
  activeWarCount: number;
  techAdvantagePoints?: number;
  isNationalFocusIdle?: boolean;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const BottomNavBarInner: React.FC<BottomNavBarProps> = ({
  activeTab,
  activeWarCount,
  isNationalFocusIdle = false,
  onSetActiveTab,
}) => {
  const { activeProfile } = useModProfiles();
  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return null;
  }
  const visualStyle =
    activeProfile.id === MODERN_UI_PROFILE_ID ? 'modern' : 'original';

  return (
    <ModernLeftCommandRail
      visualStyle={visualStyle}
      activeTab={activeTab}
      activeWarCount={activeWarCount}
      isNationalFocusIdle={isNationalFocusIdle}
      onSetActiveTab={onSetActiveTab}
    />
  );
};

export const BottomNavBar = React.memo(BottomNavBarInner);
