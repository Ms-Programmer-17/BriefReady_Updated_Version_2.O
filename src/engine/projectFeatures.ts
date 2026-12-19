import type { ProjectType } from "../data/checklists";

export type ProjectFeature = {
  id: number;
  name: string;
  cost: string;
  hours: string;
  difficulty: "Easy" | "Medium" | "Hard";
};

type FeatureRule = {
  name: string;
  pattern: RegExp;
  cost: number;
  hours: number;
  difficulty: ProjectFeature["difficulty"];
};

const commonRules: FeatureRule[] = [
  { name: "User login and authentication", pattern: /\b(login|log in|sign.?up|register|authentication|user account)\b/i, cost: 5000, hours: 10, difficulty: "Medium" },
  { name: "Dashboard", pattern: /\bdashboard\b/i, cost: 4500, hours: 9, difficulty: "Medium" },
  { name: "Search and filtering", pattern: /\b(search|filter|filtering)\b/i, cost: 3000, hours: 6, difficulty: "Medium" },
  { name: "Notifications", pattern: /\b(notifications?|alerts?|reminders?)\b/i, cost: 2500, hours: 5, difficulty: "Easy" },
  { name: "Payment integration", pattern: /\b(payment|payments|checkout|upi|cards?)\b/i, cost: 6000, hours: 12, difficulty: "Hard" },
  { name: "Contact form", pattern: /\b(contact form|enquiry form|inquiry form)\b/i, cost: 2000, hours: 4, difficulty: "Easy" },
  { name: "Image gallery", pattern: /\b(gallery|photo gallery|image gallery)\b/i, cost: 3000, hours: 6, difficulty: "Easy" },
  { name: "Booking and appointments", pattern: /\b(booking|bookings|appointment|appointments|reservation)\b/i, cost: 5500, hours: 12, difficulty: "Hard" },
  { name: "Admin management", pattern: /\b(admin panel|admin dashboard|admin|manage users|management panel)\b/i, cost: 5000, hours: 10, difficulty: "Medium" },
  { name: "Reports and analytics", pattern: /\b(reports?|analytics|reporting|statistics)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  { name: "User profile", pattern: /\b(profile|user profiles?)\b/i, cost: 2500, hours: 5, difficulty: "Easy" },
  { name: "Chat or messaging", pattern: /\b(chat|messaging|messages)\b/i, cost: 5000, hours: 10, difficulty: "Hard" },
  { name: "Responsive mobile layout", pattern: /\b(responsive|mobile.?friendly|desktop and mobile|mobile and desktop)\b/i, cost: 3500, hours: 7, difficulty: "Medium" },
  { name: "Blog section", pattern: /\b(blog|articles?)\b/i, cost: 3000, hours: 6, difficulty: "Easy" },
  { name: "Newsletter subscription", pattern: /\b(newsletter|email subscription)\b/i, cost: 2000, hours: 4, difficulty: "Easy" },
  { name: "Domain and hosting setup", pattern: /\b(domain|hosting|server|deployment|deploy)\b/i, cost: 2500, hours: 4, difficulty: "Easy" },
  { name: "Social media designs", pattern: /\b(instagram posts?|social media posts?|social posts?)\b/i, cost: 3500, hours: 8, difficulty: "Medium" },
  { name: "Logo design", pattern: /\blogos?\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  { name: "Packaging design", pattern: /\bpackaging\b/i, cost: 4500, hours: 9, difficulty: "Medium" },
  { name: "Brand guidelines", pattern: /\b(brand guidelines?|style guide)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  { name: "Product catalogue", pattern: /\b(products?|product catalogue|catalogue|catalog)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  { name: "Shopping cart", pattern: /\b(cart|shopping cart|add items?)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  { name: "Order tracking", pattern: /\b(order tracking|track orders?)\b/i, cost: 3500, hours: 7, difficulty: "Medium" },
  { name: "Attendance tracking", pattern: /\b(attendance|attendance tracking)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  { name: "Five-page website structure", pattern: /\b(five|5) pages?\b/i, cost: 7000, hours: 14, difficulty: "Medium" },
];

const typeRules: Partial<Record<ProjectType, FeatureRule[]>> = {
  Website: [
    { name: "Website page structure", pattern: /\b(home|about|services|menu|contact) pages?\b/i, cost: 6500, hours: 13, difficulty: "Medium" },
    { name: "SEO setup", pattern: /\bseo|search engine optimisation|search engine optimization\b/i, cost: 2500, hours: 5, difficulty: "Easy" },
  ],
  App: [
    { name: "Mobile app interface", pattern: /\b(android app|ios app|mobile app|mobile application)\b/i, cost: 8000, hours: 16, difficulty: "Hard" },
    { name: "Attendance tracking", pattern: /\b(attendance|attendance tracking)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  ],
  Design: [
    { name: "Logo design", pattern: /\blogos?\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
    { name: "Packaging design", pattern: /\bpackaging\b/i, cost: 4500, hours: 9, difficulty: "Medium" },
    { name: "Social media designs", pattern: /\b(instagram posts?|social media posts?|social posts?)\b/i, cost: 3500, hours: 8, difficulty: "Medium" },
  ],
  "Online store": [
    { name: "Product catalogue", pattern: /\b(products?|product catalogue|catalogue|catalog)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
    { name: "Shopping cart", pattern: /\b(cart|shopping cart|add items?)\b/i, cost: 4000, hours: 8, difficulty: "Medium" },
  ],
};

export function detectProjectFeatures(text: string, projectType: ProjectType, includeFallback = true): ProjectFeature[] {
  const rules = [...(typeRules[projectType] ?? []), ...commonRules];
  const found = new Map<string, FeatureRule>();
  for (const rule of rules) {
    if (rule.pattern.test(text) && !found.has(rule.name.toLowerCase())) {
      found.set(rule.name.toLowerCase(), rule);
    }
  }

  // A project can still be estimated when the wording does not match a known feature phrase.
  if (found.size === 0 && text.trim() && includeFallback) {
    const fallback: FeatureRule = {
      name: `${projectType === "Other" ? "Core" : projectType} project setup and delivery`,
      pattern: /./,
      cost: 5000,
      hours: 10,
      difficulty: "Medium",
    };
    found.set(fallback.name.toLowerCase(), fallback);
  }

  return [...found.values()].map((rule, index) => ({
    id: Date.now() + index,
    name: rule.name,
    cost: String(rule.cost),
    hours: String(rule.hours),
    difficulty: rule.difficulty,
  }));
}
