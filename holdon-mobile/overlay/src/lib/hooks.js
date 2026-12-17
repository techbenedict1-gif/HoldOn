import { useStore } from './store';
import { guessRegion } from './region';
export function useRegion() { const [r, setR] = useStore('region', null); return [r || guessRegion(), setR]; }
