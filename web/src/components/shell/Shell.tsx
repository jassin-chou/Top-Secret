import { themed } from '../../theme/theme';
import { ClassicShell } from './ClassicShell';
import { FreshShell } from './FreshShell';

export const Shell = themed({ classic: ClassicShell, fresh: FreshShell });
