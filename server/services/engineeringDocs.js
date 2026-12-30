// Public API contracts, served to the verified owner only. No environment values,
// prompts, tokens, student material or provider secrets are included here.
const string = { type: 'string' };
const integer = { type: 'integer' };
const ref = name => ({ $ref: '#/components/schemas/' + name });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const array = (items, minItems, maxItems) => ({ type: 'array', items, ...(minItems === undefined ? {} : { minItems }), ...(maxItems === undefined ? {} : { maxItems }) });
const json = schema => ({ 'application/json': { schema } });
const image = { type: 'string', description: 'JPEG, PNG or WebP base64 data URL (not a URL to a remote file).' };
const offset = { type: 'integer', enum: [-2, -1, 1, 2] };
const bool = { type: 'boolean' };
const context = array(ref('ContextSlide'), 0, 4);
const errors = Object.fromEntries(Object.entries({
  400: 'Invalid input', 401: 'Missing or invalid session', 413: 'JSON body exceeds 15 MB',
  429: 'Fahhem account rate limit or provider rate limit', 500: 'Unexpected server error', 502: 'Invalid or unavailable AI response',
  503: 'Account verification or AI configuration unavailable', 504: 'Upstream timeout',
}).map(([status, description]) => [status, { description, content: json(ref('Error')), ...(status === '429' ? { headers: { 'Retry-After': { description: 'Seconds until a Fahhem-limited request can be retried; absent for provider limits.', schema: { type: 'integer', minimum: 1 } } } } : {}) }]));
function study(summary, description, request, response, cached = true) {
  return { post: {
    tags: ['Study'], summary, description, requestBody: { required: true, content: json(request) },
    responses: { 200: { description: 'Validated result', content: json(response),
      ...(cached ? { headers: { 'X-Fahhem-Cache': { description: 'Cache hit, new generation or coalesced concurrent request.', schema: { type: 'string', enum: ['HIT','MISS','COALESCED'] } } } } : {}) }, ...errors },
  } };
}
export const openapi = {
  openapi: '3.0.3',
  info: { title: 'Fahhem API', version: '0.1.0', description: 'Express study API. Bearer authentication is required in authenticated deployments. Study routes enforce rolling per-account request and generation limits; cache hits and coalesced requests do not consume generation quota. Local guest preview is intentionally limited to local use. Lecture library and mistake records use Supabase directly and are not Express endpoints.' },
  servers: [{ url: 'https://fahhem-api.onrender.com', description: 'Hosted API' }, { url: 'http://localhost:8080', description: 'Docker Compose (default port)' }, { url: 'http://localhost:3000', description: 'Local Express development' }],
  security: [{ bearerAuth: [] }],
  tags: [{ name: 'Health' }, { name: 'Study' }, { name: 'Owner' }],
  paths: {
    '/api/health': { get: { tags: ['Health'], summary: 'Check process readiness', description: 'Reports configured cache backend; does not probe external services.', security: [], responses: { 200: { description: 'API ready', content: json(object({ service: { type:'string', enum:['fahhem-api'] }, status: { type:'string', enum:['ok'] }, cacheBackend: { type:'string', enum:['local','supabase'] } })) } } } },
    '/api/explain': study('Explain a slide', 'Image-grounded Jordanian Arabic explanation; optional adjacent context and bounded fallback/expansion.', object({ image, text: string, context }, ['image']), object({ explanation: ref('Explanation') })),
    '/api/questions': study('Generate practice questions', 'Generate 3–5 single-answer MCQs for a slide; bounded model fallback for transient provider failures.', object({ image, text: string }, ['image']), object({ questions: array(ref('Question'),3,5) })),
    '/api/exam': study('Generate a chapter exam', 'Slides must be evenly sampled across the inclusive range: min(range length, count × 2, 30). Count cannot exceed five questions per slide. AI generates sequential batches of at most five source slides and five questions, with up to 120 seconds per model attempt and one bounded model switch; successful batches are retained within the request.', object({ count:{type:'integer',enum:[5,10,15,20,30]},difficulty:{type:'string',enum:['easy','medium','hard','mixed']},range:object({start:{type:'integer',minimum:1},end:{type:'integer',minimum:1}}),slides:array(object({number:{type:'integer',minimum:1},image:{...image,maxLength:300000},text:string},['number','image']),1,30) }), object({ questions: array(ref('ExamQuestion'),5,30) })),
    '/api/ask': study('Ask Faheem', 'Conversational tutoring with slide evidence and labeled outside academic knowledge. Not cached.', object({ image,text:string,context,question:{type:'string',minLength:1,maxLength:1000},explanation:{type:'object',description:'Optional prior explanation for context.'},history:array(object({question:{type:'string',maxLength:1000},answer:{type:'string',maxLength:6000},contextOffsets:array(offset,0,4),usesOutsideKnowledge:bool},['question','answer']),0,6) },['image','question']), object({answer:string,contextOffsets:array(offset,0,4),usesOutsideKnowledge:bool}),false),
    '/api/audio': study('Generate English lecture audio', 'Uses the written explanation, generates an English script and synthesizes WAV with Gemini TTS. Sentence start times are approximate.', object({explanation:ref('Explanation')}), object({audio:object({sentences:array({type:'string',maxLength:500},2,12),audio:{type:'string',format:'byte',description:'Base64 WAV'},starts:array({type:'number',minimum:0},2,12),duration:{type:'number',description:'Seconds'},voice:string,model:string})})),
    '/api/admin/access': { get: { tags:['Owner'],summary:'Check owner access',responses:{200:{description:'Verified owner',content:json(object({allowed:{type:'boolean',enum:[true]}}))},401:errors[401],403:{description:'Not the configured owner',content:json(ref('Error'))},503:errors[503]}} },
    '/api/admin/explorer': { get: { tags:['Owner'],summary:'Get request-flow documentation',description:'Returns illustrative flow metadata and the OpenAPI document. Does not invoke AI or expose account data.',responses:{200:{description:'Documentation',content:json(object({flows:array({type:'object'}),openapi:{type:'object'}}))},401:errors[401],403:{description:'Not the configured owner',content:json(ref('Error'))},503:errors[503]}} },
  },
  components: {
    securitySchemes: { bearerAuth: { type:'http', scheme:'bearer', bearerFormat:'JWT', description:'Supabase access token; never a service secret.' } },
    schemas: {
      Error:object({error:string,code:{type:'string',enum:['FAHHEM_RATE_LIMIT']},retryAfterSeconds:{type:'integer',minimum:1}},['error']),
      ContextSlide:object({offset,image,text:string},['offset','image']),
      Explanation:object({title:string,overview:string,sections:array(object({heading:string,bullets:array(object({english:string,explanation:string,contextOffsets:array(offset,0,4)},['english','explanation']),1)}),1)}),
      Question:object({question:string,options:array(string,4,4),correctAnswer:{type:'integer',minimum:0,maximum:3},explanation:string}),
      ExamQuestion:{allOf:[ref('Question'),object({topic:string,sourceSlide:{...integer,minimum:1}})]},
    },
  },
};

const flow = (id, name, path, kind, input, output, generation, note) => ({ id,name,path,kind,input,output,generation,note });
export const flows = [
  flow('explain','Explanation','POST /api/explain','cached','Slide image, text, optional neighbors','Structured explanation','Gemini analyzes the slide; may expand context or switch to a fallback model.','Cache key is scoped to the verified account, source image, context and instruction version.'),
  flow('questions','Practice questions','POST /api/questions','cached','Slide image and optional extracted text','3–5 MCQs with feedback','Gemini generates and validates multiple-choice questions, with bounded fallback on transient provider failure.','Wrong answers are recorded separately through the Mistake Bank.'),
  flow('exam','Exam Mode','POST /api/exam','cached','Selected range, sampled slides, count and difficulty','Exam questions and source-slide references','Gemini generates sequential batches of at most five source slides and five questions with up to 120 seconds per attempt; on a transient failure, switch models once and retain completed batches.','Mistakes are recorded after exam submission, not by the generation endpoint.'),
  flow('ask','Ask Faheem','POST /api/ask','uncached','Question, slide, context and recent conversation','Answer, context offsets, outside-knowledge flag','Gemini answers the follow-up; may expand the slide context.','No shared or persistent study cache for follow-up conversations.'),
  flow('audio','Lecture Audio','POST /api/audio','cached','Validated written explanation','English sentences, WAV audio and estimated timings','Gemini generates the lecture script, then Gemini TTS synthesizes the audio.','The audio cache stores the validated transcript and recording together.'),
  flow('login','Google sign-in','Supabase Auth · OAuth / PKCE','direct','Google sign-in and PKCE callback','Authenticated Supabase session','Supabase Auth and Google complete the login; browser receives the session.','Express verifies the access token on protected requests; no Google secret in the browser.'),
  flow('library','My Lectures','Supabase Database + Storage','direct','Signed-in account, lecture metadata and file','Private lecture list, saved or downloaded PDF','Supabase RLS protects lecture rows and private file storage.','The browser talks directly to Supabase. Express and Gemini are not involved.'),
  flow('mistakes','Mistake Bank','Supabase RPC · record_study_attempts','direct','Question snapshot, selected answer, source and event ID','Private mistake record and review status','Supabase validates the account and records attempts atomically with RLS.','Existing questions can be corrected or reopened; no Gemini request is needed.'),
  flow('health','API Health','GET /api/health','health','No request body or authentication','Service, status and configured cache backend','Express returns process readiness.','Does not verify external service availability.'),
];
