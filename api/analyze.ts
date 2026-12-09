import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleAnalyzeRequest } from '../src/server/analyzeHandler.js';

export const config = {
  api: {
    bodyParser: false
  }
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleAnalyzeRequest(req, res);
}
