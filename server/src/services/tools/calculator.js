import { all, create } from 'mathjs';
import { z } from 'zod';
import { TOOLS } from '../../config/constants.js';
import { AppError } from '../../utils/AppError.js';
import { defineTool } from './registry.js';

const MAX_EXPRESSION_LENGTH = 300;

const math = create(all);
const evaluate = math.evaluate.bind(math);

// Block functions that can change the engine or build code from text.
const blocked = () => {
  throw new Error('This function is disabled');
};
math.import(
  {
    import: blocked,
    createUnit: blocked,
    evaluate: blocked,
    parse: blocked,
    simplify: blocked,
    derivative: blocked,
    resolve: blocked,
  },
  { override: true },
);

export const calculate = (expression) => {
  let value;
  try {
    value = evaluate(expression);
  } catch (err) {
    throw new AppError(`Cannot evaluate: ${err.message}`, 400, { code: 'BAD_EXPRESSION' });
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new AppError('Result is not a finite number', 400, { code: 'BAD_EXPRESSION' });
  }
  if (typeof value === 'function' || value === undefined) {
    throw new AppError('Expression did not produce a value', 400, { code: 'BAD_EXPRESSION' });
  }
  return {
    expression,
    result: math.format(value, { precision: 14 }),
    ...(typeof value === 'number' && { value }),
  };
};

export const calculatorTool = defineTool({
  name: TOOLS.CALCULATOR,
  description:
    'Evaluate a math expression exactly. Supports units (e.g. "12 km to miles"), percentages (write "200 * 15%"), and functions like sqrt, log, round. Use it for every calculation instead of doing math yourself.',
  schema: z.object({
    expression: z
      .string()
      .trim()
      .min(1)
      .max(MAX_EXPRESSION_LENGTH, `Keep expressions under ${MAX_EXPRESSION_LENGTH} characters`),
  }),
  execute: ({ expression }) => calculate(expression),
  summarize: (out) => `${out.expression} = ${out.result}`,
});
