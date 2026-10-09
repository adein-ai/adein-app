import assert from "node:assert/strict";
import { test } from "node:test";
import { isCatalogSitemap, orderChildSitemaps } from "./sitemap";

test("orderChildSitemaps: articles, then products and collections, then pages; metaobjects last", () => {
  const children = [
    "https://x.com/sitemap_metaobjects_1.xml",
    "https://x.com/sitemap_pages_1.xml",
    "https://x.com/sitemap_products_1.xml?from=1",
    "https://x.com/sitemap_blogs_1.xml",
    "https://x.com/sitemap_collections_1.xml",
    "https://x.com/sitemap_other.xml",
  ];
  assert.deepEqual(orderChildSitemaps(children), [
    "https://x.com/sitemap_blogs_1.xml",
    "https://x.com/sitemap_products_1.xml?from=1",
    "https://x.com/sitemap_collections_1.xml",
    "https://x.com/sitemap_pages_1.xml",
    "https://x.com/sitemap_other.xml",
    "https://x.com/sitemap_metaobjects_1.xml",
  ]);
});

test("isCatalogSitemap: product and collection sitemaps are capped, metaobject ones are not catalogue", () => {
  assert.equal(isCatalogSitemap("https://x.com/sitemap_products_1.xml"), true);
  assert.equal(isCatalogSitemap("https://x.com/sitemap_collections_1.xml"), true);
  assert.equal(isCatalogSitemap("https://x.com/sitemap_metaobjects_product_1.xml"), false);
  assert.equal(isCatalogSitemap("https://x.com/sitemap_blogs_1.xml"), false);
});
