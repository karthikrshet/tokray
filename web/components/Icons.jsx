// One place that maps tokray concepts to react-icons (Lucide set), so the UI stays consistent.
import {
  LuRepeat2,
  LuFileStack,
  LuRotateCcw,
  LuDatabaseZap,
  LuFileText,
  LuCpu,
  LuTriangleAlert,
} from 'react-icons/lu';

export const DETECTOR_ICON = {
  'repeated-reads': LuRepeat2,
  'oversized-output': LuFileStack,
  'retry-loops': LuRotateCcw,
  'cache-breaks': LuDatabaseZap,
  'context-files': LuFileText,
  'model-overkill': LuCpu,
};

export function DetectorIcon({ id, size = 18 }) {
  const Icon = DETECTOR_ICON[id] || LuTriangleAlert;
  return <Icon size={size} aria-hidden="true" />;
}
