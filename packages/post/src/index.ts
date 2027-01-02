// SPDX-License-Identifier: GPL-3.0-or-later
// @amp/post: solution store, derived values, field evaluation at points, sampling for plots, CSV export (DevLog-010);
// results kernels (DevLog-026): field expressions, datasets (steps, cut points, cut lines, 2D edges), evaluations.
export { Locator, locatorFor, evaluateField, type Located } from './evaluate.ts';
export { solvedCells, type SolvedCells, type SolvedOf, type SolvedUse } from './solved.ts';
export { onSolvedSide, facetSides, notDefinedText } from './defined.ts';
export { SolutionStore, rememberMesh, attachMesh, meshOf, fieldOf } from './store.ts';
export { integrate, extrema } from './derived.ts';
export { sample, linePoints, gridPoints, toCsv, type SampleOptions } from './sample.ts';
export * as refine from './refine.mjs';
export { locatePoints, interpolate, recoverDG0, recoverPerDomain, recoveryGroups, elementNodalOf, derivedValues, mapToPhysical, flatPoints, NODE_REF, type PointSet, type DerivedMode } from './points.ts';
export { compileFieldExpr, refused, evaluateExpr, isPointSet, paramLookup, type ExprOptions, type FieldExpr, type Motion, type ParamScope, type ParamValue } from './expr.ts';
export {
  solutionSteps, cutPoints, cutLine, lineCrossings, edgeDataset, domainQuad, boundaryQuad, facetCell, facetsOfBoundaries, cellsOfDomains,
  type StepSelect, type SolutionSteps, type CutPointsDataset, type LineDataset, type EdgeDataset, type QuadSet,
} from './datasets.ts';
export { evalPoint, evalGlobal, scalarPerStep, evalIntegral, evalAverage, evalMax, evalMin, evalMeasure, spaceOf, type Region, type EvalOptions, type EvalResult, type ExtremeMethod } from './evaluations.ts';
export { buildSpace, solutionSpace, spaceBox, locateIn, lineIn, phasesAt, phaseSlope, type Space, type SpaceOp, type PointMap, type MappedSet } from './space.ts';
export { aheadOf, givenName, givenScalar, oneName, oneNameOnly, ownerOf, pairOf, partnerOf, scalarPair, storedName, type Pair } from './pairs.ts';
export { sideNotes } from './sides.ts';
export { overlapReason } from './touching.ts';
export { bodySurface, MAX_BODY, type BodySurface } from './body.ts';
export { planeIn, planeAxes, flatBody, type PlaneDataset, type Triangles } from './plane.ts';
export { kindOf, compNamesIn, azimuthalOrder } from './mapped.ts';
export { cellPeriods, type CellPeriod } from './array.ts';
export { rankModes, sweptVolume, signChanges, type ModeRule, type ModeOptions, type ModeGroup, type ModeRanking } from './modes.ts';
export { fieldOnSection, sectionPoints, type SectionPlane, type SectionOptions } from './section.ts';
export { levelSpacings, density, independentLevels, wignerLevels, SPACINGS_MIN, type LevelSpacings } from './spacings.ts';
export { modeOverlap, type OverlapMode, type OverlapOptions, type Overlap } from './overlap.ts';
