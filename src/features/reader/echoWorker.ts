import {
  ECHO_SCORE_THRESHOLD,
  EchoCandidateThread,
  EchoMatch,
  findEchoSuggestion,
} from './echoMatcher';

export interface EchoWorkerRequest {
  requestId: number;
  paragraphs: string[];
  candidates: EchoCandidateThread[];
  threshold?: number;
}

export interface EchoWorkerResponse {
  requestId: number;
  match: EchoMatch | null;
}

self.addEventListener('message', (event: MessageEvent<EchoWorkerRequest>) => {
  const {requestId, paragraphs, candidates, threshold = ECHO_SCORE_THRESHOLD} = event.data;
  const match = findEchoSuggestion(paragraphs, candidates, threshold);
  const response: EchoWorkerResponse = {requestId, match};
  self.postMessage(response);
});
