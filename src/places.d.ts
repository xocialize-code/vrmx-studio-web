import type { StudioModule } from './modules';
export interface StudioPlace { id: string; name: string; title: string; icon: string; module: string; of: string[] }
export const PLACES: Readonly<Record<string, Readonly<Omit<StudioPlace, 'of'>>>>;
export function placesOf(modules: StudioModule[]): StudioPlace[];
export function placeAt(places: StudioPlace[], active: string, shown?: string | null): string | null;
