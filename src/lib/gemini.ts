import { createOpenAI } from '@ai-sdk/openai';
import { getSystemSetting } from '@/lib/settings';

export async function getGeminiModel() {
  const apiKey = (await getSystemSetting('GEMINI_API_KEY'))?.trim();
  const model = (await getSystemSetting('GEMINI_MODEL'))?.trim();

  if (!apiKey || !model) {
    return null;
  }

  const gemini = createOpenAI({
    apiKey,
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    compatibility: 'compatible',
  });

  return gemini(model);
}