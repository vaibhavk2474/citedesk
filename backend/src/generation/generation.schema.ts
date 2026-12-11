import { answerLimits } from "./generation.prompt.js";

export const citedAnswerSchema = {
  type: "object",
  additionalProperties: false,
  required: ["status", "paragraphs"],
  properties: {
    status: { type: "string", enum: ["answered", "insufficient_evidence"] },
    paragraphs: {
      type: "array",
      maxItems: answerLimits.paragraphs,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "excerpts"],
        properties: {
          text: { type: "string" },
          excerpts: {
            type: "array",
            minItems: 1,
            maxItems: answerLimits.excerptsPerParagraph,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["source", "quote"],
              properties: {
                source: { type: "integer", minimum: 1 },
                quote: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
};
