import { documentService } from '../documents/documentService.js';
import { calculatorTool } from './calculator.js';
import { createDocRetrievalTool } from './docRetrieval.js';
import { createToolRegistry } from './registry.js';
import { createWebSearchTool } from './webSearch.js';
import { createWikipediaTool } from './wikipedia.js';

export const toolRegistry = createToolRegistry([
  createWebSearchTool(),
  createWikipediaTool(),
  calculatorTool,
  createDocRetrievalTool({ documentService }),
]);
