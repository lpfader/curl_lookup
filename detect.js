// Guess what a site is built with (CMS, site builder, store platform,
// framework) from its headers, cookies and HTML.
//
// Each fingerprint lists clues. Clues add up to a score; the more and the
// stronger the clues, the more confident the guess. To teach HeadsUp a new
// platform, add an entry to FINGERPRINTS.

const FINGERPRINTS = [
  {
    name: "WordPress", type: "CMS",
    generator: /^WordPress\s*([\d.]+)?/i,
    html: [
      [/\/wp-content\//i, "Loads files from /wp-content/"],
      [/\/wp-includes\//i, "Loads files from /wp-includes/"],
      [/wp-json/i, "Mentions the WordPress REST API (wp-json)"],
    ],
    headers: [["link", /wp-json|wp\.me/i, "Link header points to the WordPress API"], ["x-pingback", /xmlrpc\.php/i, "X-Pingback points to xmlrpc.php"]],
    cookies: [[/^(wordpress_|wp-settings|wp_)/i, "Sets a WordPress cookie"]],
  },
  {
    name: "Shopify", type: "E-commerce",
    html: [
      [/cdn\.shopify\.com/i, "Loads files from cdn.shopify.com"],
      [/Shopify\.theme|window\.Shopify/i, "Contains Shopify's page script"],
    ],
    headers: [["x-shopid", /./, "Has an X-ShopId header"], ["x-shopify-stage", /./, "Has an X-Shopify-Stage header"], ["powered-by", /shopify/i, "Says Powered-By: Shopify"]],
    cookies: [[/^(_shopify_|cart_sig|secure_customer_sig)/i, "Sets a Shopify cookie"]],
  },
  {
    name: "Wix", type: "Site builder",
    generator: /^Wix\.com/i,
    html: [[/static\.wixstatic\.com|static\.parastorage\.com/i, "Loads files from Wix's servers"]],
    headers: [["x-wix-request-id", /./, "Has an X-Wix-Request-Id header"]],
  },
  {
    name: "Squarespace", type: "Site builder",
    html: [
      [/static1\.squarespace\.com|assets\.squarespace\.com/i, "Loads files from Squarespace's servers"],
      [/Static\.SQUARESPACE_CONTEXT/i, "Contains Squarespace's page data"],
    ],
    headers: [["server", /squarespace/i, "Server is Squarespace"]],
  },
  {
    name: "Webflow", type: "Site builder",
    generator: /^Webflow/i,
    html: [
      [/data-wf-page|data-wf-site/i, "Has Webflow page attributes"],
      [/website-files\.com/i, "Loads files from Webflow's CDN"],
    ],
  },
  {
    name: "Framer", type: "Site builder",
    generator: /^Framer/i,
    html: [[/framerusercontent\.com/i, "Loads files from Framer's CDN"]],
  },
  {
    name: "GoDaddy Website Builder", type: "Site builder",
    generator: /Go\s?Daddy|Starfield/i,
    html: [[/img1\.wsimg\.com/i, "Loads files from GoDaddy's CDN"]],
  },
  {
    name: "Weebly", type: "Site builder",
    html: [[/editmysite\.com|weebly\.com\/weebly/i, "Loads files from Weebly's servers"]],
  },
  {
    name: "Drupal", type: "CMS",
    generator: /^Drupal\s*([\d.]+)?/i,
    html: [
      [/\/sites\/default\/files\//i, "Loads files from /sites/default/files/"],
      [/Drupal\.settings|drupalSettings/i, "Contains Drupal's page settings"],
    ],
    headers: [["x-generator", /drupal/i, "X-Generator says Drupal"], ["x-drupal-cache", /./, "Has an X-Drupal-Cache header"], ["x-drupal-dynamic-cache", /./, "Has an X-Drupal-Dynamic-Cache header"]],
  },
  {
    name: "Joomla", type: "CMS",
    generator: /^Joomla!?\s*([\d.]+)?/i,
    html: [[/\/media\/jui\/|\/media\/system\/js\//i, "Loads Joomla's built-in scripts"], [/option=com_/i, "Uses Joomla component URLs"]],
  },
  {
    name: "Ghost", type: "CMS",
    generator: /^Ghost\s*([\d.]+)?/i,
    html: [[/ghost-(?:portal|search|sodo)|content\/images\/size\//i, "Uses Ghost's file layout"]],
    headers: [["x-ghost-cache-status", /./, "Has a Ghost cache header"]],
  },
  {
    name: "TYPO3", type: "CMS",
    generator: /^TYPO3\s*([\d.]+)?/i,
    html: [[/\/typo3conf\/|\/typo3temp\//i, "Loads files from TYPO3 folders"]],
  },
  {
    name: "Craft CMS", type: "CMS",
    headers: [["x-powered-by", /craft cms/i, "X-Powered-By says Craft CMS"]],
    cookies: [[/^CraftSessionId/i, "Sets a Craft CMS session cookie"]],
  },
  {
    name: "HubSpot CMS", type: "CMS",
    generator: /^HubSpot/i,
    html: [[/hubspotusercontent|hs-sites\.com/i, "Loads files from HubSpot's servers"]],
  },
  {
    name: "Blogger", type: "CMS",
    generator: /^Blogger/i,
    html: [[/blogger\.com\/static|blogblog\.com/i, "Loads files from Blogger"]],
  },
  {
    name: "Magento / Adobe Commerce", type: "E-commerce",
    html: [[/Mage\.Cookies|mage\/cookies|\/static\/version\d+\//i, "Contains Magento scripts"]],
    headers: [["x-magento-cache-debug", /./, "Has a Magento cache header"], ["x-magento-tags", /./, "Has a Magento tags header"]],
    cookies: [[/^(frontend|mage-cache-storage|mage-translation)/i, "Sets a Magento cookie"]],
  },
  {
    name: "BigCommerce", type: "E-commerce",
    html: [[/cdn\d*\.bigcommerce\.com/i, "Loads files from BigCommerce's CDN"]],
  },
  {
    name: "WooCommerce", type: "E-commerce", addon: "WordPress",
    generator: /^WooCommerce\s*([\d.]+)?/i,
    html: [
      [/wp-content\/plugins\/woocommerce\//i, "Loads the WooCommerce plugin"],
      [/<body[^>]*class="[^"]*\bwoocommerce\b/i, "Page is marked as a WooCommerce page"],
    ],
    cookies: [[/^woocommerce_/i, "Sets a WooCommerce cookie"]],
  },
  {
    name: "Next.js", type: "Framework",
    html: [
      [/\/_next\/static\//i, "Loads files from /_next/static/"],
      [/__NEXT_DATA__|self\.__next_f/i, "Contains Next.js page data"],
    ],
    headers: [["x-powered-by", /next\.js/i, "X-Powered-By says Next.js"], ["x-nextjs-cache", /./, "Has a Next.js cache header"]],
  },
  {
    name: "Nuxt", type: "Framework",
    html: [
      [/\/_nuxt\//i, "Loads files from /_nuxt/"],
      [/__NUXT__|__NUXT_DATA__/i, "Contains Nuxt page data"],
    ],
  },
  {
    name: "Gatsby", type: "Static site generator",
    generator: /^Gatsby\s*([\d.]+)?/i,
    html: [[/id="___gatsby"/i, "Has Gatsby's page wrapper"]],
  },
  {
    name: "Hugo", type: "Static site generator",
    generator: /^Hugo\s*([\d.]+)?/i,
  },
  {
    name: "Jekyll", type: "Static site generator",
    generator: /^Jekyll\s*v?([\d.]+)?/i,
  },
  {
    name: "Astro", type: "Framework",
    generator: /^Astro\s*v?([\d.]+)?/i,
    html: [[/<astro-island|astro-[a-z0-9]{8}/i, "Contains Astro components"]],
  },
];

const W = { generator: 10, header: 5, cookie: 4, html: 3 };

function parseAttrs(tag) {
  const attrs = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attrs[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  }
  return attrs;
}

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}

function pageInfo(html) {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => parseAttrs(m[0]));
  const meta = (key) => {
    const m = metas.find((a) => (a.name || a.property || "").toLowerCase() === key);
    return m && m.content ? decodeEntities(m.content) : null;
  };
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {
    title: title ? decodeEntities(title[1]).slice(0, 300) || null : meta("og:title"),
    description: (meta("description") || meta("og:description") || "").slice(0, 500) || null,
    generators: metas
      .filter((a) => (a.name || "").toLowerCase() === "generator" && a.content)
      .map((a) => decodeEntities(a.content)),
  };
}

/**
 * @param {Array<[string,string]>} headers  lowercase name/value pairs
 * @param {string} html                     the start of the page's HTML ("" if none)
 */
function detect(headers, html = "") {
  const info = pageInfo(html);
  const cookieNames = headers
    .filter(([n]) => n === "set-cookie")
    .map(([, v]) => v.split("=")[0].trim());

  const found = [];
  for (const fp of FINGERPRINTS) {
    let score = 0;
    let version = null;
    const evidence = [];

    if (fp.generator) {
      for (const g of info.generators) {
        const m = g.match(fp.generator);
        if (m) {
          score += W.generator;
          version = m[1] || null;
          evidence.push(`The page says it was made with "${g}"`);
          break;
        }
      }
    }
    for (const [name, re, why] of fp.headers || []) {
      if (headers.some(([n, v]) => n === name && re.test(v))) { score += W.header; evidence.push(why); }
    }
    for (const [re, why] of fp.cookies || []) {
      const hit = cookieNames.find((c) => re.test(c));
      if (hit) { score += W.cookie; evidence.push(`${why} (${hit})`); }
    }
    for (const [re, why] of fp.html || []) {
      if (re.test(html)) { score += W.html; evidence.push(why); }
    }

    if (score >= W.html) {
      found.push({
        name: fp.name,
        type: fp.type,
        addon: fp.addon || null,
        version,
        score,
        confidence: score >= 8 ? "Very likely" : score >= 5 ? "Likely" : "Possibly",
        evidence,
      });
    }
  }
  found.sort((a, b) => b.score - a.score);

  // A generator tag we don't have a fingerprint for is still worth showing.
  const known = new Set(found.flatMap((f) => f.evidence));
  const otherGenerators = info.generators.filter((g) => ![...known].some((e) => e.includes(`"${g}"`)));

  return {
    title: info.title,
    description: info.description,
    tech: found,
    otherGenerators,
  };
}

module.exports = { detect, FINGERPRINTS };
