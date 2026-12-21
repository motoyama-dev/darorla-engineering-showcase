export const planetIds = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
export type PlanetId = typeof planetIds[number];
export type BodyId = 'sun' | PlanetId | 'moon';
