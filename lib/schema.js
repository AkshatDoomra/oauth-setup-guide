const str = { type: 'string' };
const list = (items) => ({ type: 'array', items });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties) });

// A claim is one statement plus the evidence the writer says supports it.
const evidence = {
  source_id: { type: 'string', description: 'Id of the source or test that supports this, or empty' },
  quotes: {
    ...list(str),
    description: '1 to 3 exact passages from that source, 5 to 40 words each, together covering the whole claim',
  },
};
const claim = obj({ text: str, ...evidence });

export const PLAN_SCHEMA = obj({
  found: { type: 'boolean' },
  app_name: str,
  official_domains: list(str),
  oauth_host: str,
  developer_portal_url: str,
  follow_up_queries: list(str),
});

export const PICK_SCHEMA = obj({ urls: list(str) });

// The ids are fixed in the schema, so an answer always belongs to a known claim.
export const checkSchema = (ids) => obj({
  verdicts: list(
    obj({
      id: { type: 'string', enum: ids },
      missing: str,
      verdict: { type: 'string', enum: ['supported', 'not_supported', 'misleading'] },
    }),
  ),
});

export const repairSchema = (ids, sourceIds) =>
  obj({
    repairs: list(
      obj({
        id: { type: 'string', enum: ids },
        text: str,
        ...evidence,
        source_id: { type: 'string', enum: [...sourceIds, ''] },
      }),
    ),
  });

export const GUIDE_SCHEMA = obj({
  app_name: str,
  supports_oauth: { type: 'string', enum: ['yes', 'no', 'unclear'] },
  summary: str,
  difficulty: { type: 'string', enum: ['easy', 'medium', 'hard', 'unknown'] },
  difficulty_reason: str,
  hands_on_time: str,
  approval_wait: claim,
  cost: claim,
  review_required: claim,
  requirements: list(claim),
  gotchas: list(claim),
  steps: list(
    obj({
      title: str,
      detail: str,
      who: { type: 'string', enum: ['agent', 'you', 'both'] },
      ...evidence,
    }),
  ),
  blockers: list(obj({ problem: str, what_to_do: str, ...evidence })),
  next_action: str,
  open_questions: list(str),
});
