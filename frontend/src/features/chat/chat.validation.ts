export const maxQuestionLength = 2_000;

export function validateQuestion(input: string): string | undefined {
  const question = input.trim();
  return question.length > 0 && question.length <= maxQuestionLength ? question : undefined;
}
