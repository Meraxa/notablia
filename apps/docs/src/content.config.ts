import { defineCollection } from "astro:content";
import { docsSchema } from "@astrojs/starlight/schema";
import { z } from "astro/zod";
import { okfLoader } from "./loader";

export const collections = {
  docs: defineCollection({
    loader: okfLoader(),
    schema: docsSchema({
      // notablia's OKF keys (docs/development/documentation.md).
      extend: z.object({
        type: z.string().optional(),
        status: z.enum(["draft", "stable"]).optional(),
        tags: z.array(z.string()).optional(),
        // A milestone such as M5, or a part of a split one such as M4a (DOCS-5).
        "x-notablia-planned": z
          .string()
          .regex(/^M\d+[a-z]?$/)
          .optional(),
      }),
    }),
  }),
};
