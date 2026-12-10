import type { Footer, Header } from "../payload-types";
import { doc, link, para } from "./lexical";

type HeaderSeed = Omit<Header, "id" | "createdAt" | "updatedAt">;
type FooterSeed = Omit<Footer, "id" | "createdAt" | "updatedAt">;
type FooterSections = NonNullable<Footer["sections"]>;

export const headerEn = (logo: number): HeaderSeed => {
  return {
    logo,
    nav: [
      {
        label: "Product",
        link: "/product",
        children: [
          { label: "Translation workflow", link: "/product/workflow" },
          { label: "Glossaries", link: "/product/glossaries" },
          { label: "Integrations", link: "/product/integrations" },
          { label: "Security", link: "/product/security" },
        ],
      },
      {
        label: "Solutions",
        link: "/solutions",
        children: [
          { label: "For marketing teams", link: "/solutions/marketing" },
          { label: "For product teams", link: "/solutions/product" },
        ],
      },
      { label: "Pricing", link: "/pricing" },
      { label: "Customers", link: "/customers" },
      { label: "Blog", link: "/blog" },
    ],
    cta: { label: "Book a demo", link: "/demo" },
    announcement: "New in December: translate your site header and footer in one click.",
  };
};

export const headerDe: HeaderSeed = {
  nav: [
    {
      label: "Produkt",
      link: "/product",
      children: [
        { label: "Übersetzungsablauf", link: "/product/workflow" },
        { label: "Glossare", link: "/product/glossaries" },
      ],
    },
    { label: "Preise", link: "/pricing" },
    { label: "Kunden", link: "/customers" },
    { label: "Blog", link: "/blog" },
  ],
  cta: { label: null },
  announcement: "Neu im Sommer: Glossare für alle Tarife.",
};

export const footerEn: FooterSeed = {
  columns: [
    {
      title: "Product",
      links: [
        { label: "Overview", link: "/product" },
        { label: "Translation workflow", link: "/product/workflow" },
        { label: "Glossaries", link: "/product/glossaries" },
        { label: "Integrations", link: "/product/integrations" },
        { label: "Pricing", link: "/pricing" },
      ],
    },
    {
      title: "Company",
      links: [
        { label: "About us", link: "/about" },
        { label: "Careers", link: "/careers" },
        { label: "Press", link: "/press" },
        { label: "Contact", link: "/contact" },
      ],
    },
    {
      title: "Resources",
      links: [
        { label: "Blog", link: "/blog" },
        { label: "Help centre", link: "/help" },
        { label: "API reference", link: "/docs/api" },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Privacy policy", link: "/legal/privacy" },
        { label: "Terms of service", link: "/legal/terms" },
        { label: "Cookie settings", link: "/legal/cookies" },
      ],
    },
  ],
  sections: [
    {
      blockType: "socialLinks",
      links: [
        { platform: "linkedin", url: "https://www.linkedin.com/company/northwind" },
        { platform: "github", url: "https://github.com/northwind" },
        { platform: "youtube", url: "https://www.youtube.com/@northwind" },
      ],
    },
    {
      blockType: "newsletter",
      heading: "Stay in the loop",
      description: "One email a month with product news and tips for multilingual sites.",
      buttonLabel: "Subscribe",
    },
    {
      blockType: "footerText",
      content: doc(
        para(
          "Northwind helps teams publish in every language they sell in. Questions? Write to ",
          link("hello@northwind.example", "mailto:hello@northwind.example"),
          "."
        )
      ),
    },
  ],
  legal: doc(
    para(
      "Northwind GmbH, Rua Augusta 100, 1100-053 Lisbon, Portugal. VAT ID PT123456789. Read our ",
      link("privacy policy", "/legal/privacy"),
      " to learn how we handle your data."
    )
  ),
  copyright: "© 2026 Northwind GmbH. All rights reserved.",
};

const deSection = (section: FooterSections[number]): FooterSections[number] => {
  switch (section.blockType) {
    case "newsletter": {
      return {
        ...section,
        heading: "Bleiben Sie informiert",
        description: null,
        buttonLabel: "Abonnieren",
      };
    }
    case "footerText": {
      return {
        ...section,
        content: doc(para("Northwind hilft Teams, in jeder Sprache zu veröffentlichen.")),
      };
    }
    default: {
      return section;
    }
  }
};

/** Takes the English sections as saved, with their ids, because the blocks field is not localized. */
export const footerDe = (savedSections: FooterSections): FooterSeed => {
  return {
    columns: [
      {
        title: "Produkt",
        links: [
          { label: "Überblick", link: "/product" },
          { label: "Übersetzungsablauf", link: "/product/workflow" },
          { label: "Preise", link: "/pricing" },
        ],
      },
      {
        title: "Unternehmen",
        links: [
          { label: "Über uns", link: "/about" },
          { label: "Karriere", link: "/careers" },
          { label: "Kontakt", link: "/contact" },
        ],
      },
    ],
    sections: savedSections.map(deSection),
    legal: null,
    copyright: "© 2025 Northwind GmbH. Alle Rechte vorbehalten.",
  };
};
