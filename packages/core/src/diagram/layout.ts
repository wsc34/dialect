/**
 * The drawn layout of a diagram, or undefined when it is shown as lists (a `flow` diagram with
 * containers, DL0415). Shared by the renderer (5.3.1) and routing (6.1.2), so a token's route
 * is measured on the drawing the reader sees (AS-4).
 */
import type { DiagramLayout } from '../ast.js';
import { layoutBus } from './bus.js';
import { flowDrawable, layoutFlow } from './flow.js';
import type { DiagramGraph } from './graph.js';

export function layoutOf(graph: DiagramGraph): DiagramLayout | undefined {
  if (graph.layout === 'bus') return layoutBus(graph);
  if (graph.layout === 'flow' && flowDrawable(graph)) return layoutFlow(graph);
  return undefined;
}
