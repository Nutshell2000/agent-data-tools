import { SPEECH_VOICES } from "../routes/ai-text";
export { HOSTED_LANGUAGES_TEXT, HOSTED_LANGUAGE_COUNT } from "./melo";
/** How many hosted (server-made) voices the speech tools list, across every language: the number copy says, never typed by hand. */
export const HOSTED_VOICE_COUNT = Object.values(SPEECH_VOICES).reduce((n, v) => n + v.length, 0);
