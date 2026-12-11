import { describe, it, expect } from "vitest";
import type { Field } from "payload";
import { isTranslatableField } from "../field-guards.js";

describe("field-guards", () => {
  describe("isTranslatableField", () => {
    it("returns true for text field", () => {
      const field: Field = { name: "title", type: "text" };
      expect(isTranslatableField(field)).toBe(true);
    });

    it("returns true for textarea field", () => {
      const field: Field = { name: "description", type: "textarea" };
      expect(isTranslatableField(field)).toBe(true);
    });

    it("returns true for richText field", () => {
      const field: Field = { name: "content", type: "richText" };
      expect(isTranslatableField(field)).toBe(true);
    });

    it("returns false for select field", () => {
      const field: Field = { name: "status", type: "select", options: ["draft", "published"] };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for number field", () => {
      const field: Field = { name: "price", type: "number" };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for checkbox field", () => {
      const field: Field = { name: "active", type: "checkbox" };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for date field", () => {
      const field: Field = { name: "createdAt", type: "date" };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for email field", () => {
      const field: Field = { name: "email", type: "email" };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for relationship field", () => {
      const field: Field = { name: "author", type: "relationship", relationTo: "users" };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for upload field", () => {
      const field: Field = { name: "image", type: "upload", relationTo: "media" };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for array field", () => {
      const field: Field = { name: "items", type: "array", fields: [] };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for group field", () => {
      const field: Field = { name: "meta", type: "group", fields: [] };
      expect(isTranslatableField(field)).toBe(false);
    });

    it("returns false for blocks field", () => {
      const field: Field = { name: "layout", type: "blocks", blocks: [] };
      expect(isTranslatableField(field)).toBe(false);
    });
  });
});
