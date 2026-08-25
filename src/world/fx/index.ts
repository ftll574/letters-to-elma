/**
 * src/world/fx/index.ts — public barrel for the FX layer.
 *
 * Every fx module is re-exported wholesale (`export *`), so new exports are
 * available from '../fx' without touching this file. Consumers include the
 * six chapter dioramas, props builders' siblings, main.ts, and core/postfx
 * (which imports FilmGrade/QualityFlags directly by path).
 */
export * from './shared';
export * from './SkyGradient';
export * from './Starfield';
export * from './AuroraRibbon';
export * from './Rainfall';
export * from './Snowfall';
export * from './FireflyField';
export * from './WaterPlane';
export * from './PineInstances';
export * from './GrassInstances';
export * from './HouseRow';
export * from './LanternPoint';
export * from './WoodenChest';
export * from './ColorScript';
export * from './QualityFlags';
export * from './CelShade';
export * from './InkOutline';
export * from './PaintedClouds';
export * from './FilmGrade';
export * from './DawnGrade';
export * from './MistBank';
export * from './BirdFlock';
export * from './GodRays';
export * from './SkyWhale';
export * from './FireworksBloom';
