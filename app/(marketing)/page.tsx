import { SiteHome } from "@/app/components/site/SiteHome";
import { FAQS } from "@/app/components/site/site-data";

/** FAQPage entity — the FAQ block is the page's most citable content. */
const FAQ_JSONLD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: FAQ_JSONLD }}
      />
      <SiteHome />
    </>
  );
}
