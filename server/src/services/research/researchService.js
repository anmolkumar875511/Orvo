import { ORCHESTRATOR } from '../../config/constants.js';
import { assertDbReady } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { documentService as defaultDocuments } from '../documents/documentService.js';
import { orchestrator as defaultOrchestrator } from '../orchestrator/index.js';
import { researchRepo } from '../orchestrator/researchRepo.js';

const notFound = () => new AppError('Research not found', 404, { code: 'NOT_FOUND' });

export const createResearchService = ({
  repo = researchRepo,
  orchestrator = defaultOrchestrator,
  documentService = defaultDocuments,
  assertDb = assertDbReady,
} = {}) => {
  // Uploaded documents the run may use: the ones asked for, or all of them.
  const pickDocuments = async (ids) => {
    const all = await documentService.list();
    const chosen = ids?.length ? all.filter((d) => ids.includes(String(d._id))) : all;
    return chosen
      .slice(0, ORCHESTRATOR.MAX_DOCUMENTS)
      .map((d) => ({ id: String(d._id), name: d.name }));
  };

  const create = async ({ query, documentIds }) => {
    assertDb();
    if (!orchestrator.hasCapacity()) {
      throw new AppError('Too many research runs are in progress. Try again soon.', 429, {
        code: 'TOO_MANY_RUNS',
      });
    }

    const documents = await pickDocuments(documentIds);
    const research = await repo.createResearch({ query, documentIds: documents.map((d) => d.id) });
    const id = String(research._id);
    orchestrator.start({ id, query, documents });
    return { id };
  };

  const get = async (id) => {
    assertDb();
    const found = await repo.getResearch(id);
    if (!found) throw notFound();
    return found;
  };

  const list = async ({ limit }) => {
    assertDb();
    return repo.listResearch({ limit });
  };

  const rerun = async (id) => {
    const { research } = await get(id);
    return create({ query: research.query, documentIds: research.documentIds });
  };

  const cancel = async (id) => {
    assertDb();
    if (orchestrator.cancel(id)) return { id, status: 'cancelling' };
    if (!(await repo.findResearch(id))) throw notFound();
    throw new AppError('This run is not active', 409, { code: 'NOT_ACTIVE' });
  };

  return { create, get, list, rerun, cancel };
};

export const researchService = createResearchService();
