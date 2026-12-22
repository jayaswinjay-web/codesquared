import { json } from '../_utils.js';
import problems from '../../../data/problems.json';

/* Public preview catalog. Only list metadata is exposed here; full problem
 * statements, examples, tests and starter code stay behind /data/problems.json
 * (signed-in learners only). All problems are listed so the public Compete page
 * keeps the same deterministic daily and weekly problem selection. */
function publicPreview(problem) {
  return {
    id: problem.id,
    title: problem.title,
    difficulty: problem.difficulty,
    topics: Array.isArray(problem.topics) ? problem.topics.slice(0, 4) : [],
    supportedLanguages: Array.isArray(problem.supportedLanguages) ? problem.supportedLanguages.slice() : []
  };
}

export function onRequestGet() {
  return json(problems.filter(Boolean).map(publicPreview));
}
