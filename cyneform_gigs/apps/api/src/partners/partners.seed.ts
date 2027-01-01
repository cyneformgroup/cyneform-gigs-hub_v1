import { randomUUID } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";

type SeedItem = readonly [name: string, points: number, entails: string, rationale: string];
type SeedCategory = readonly [name: string, items: readonly SeedItem[]];

const scg: readonly SeedCategory[] = [
  [
    "Strategic Leadership & Vision",
    [
      [
        "Vision & Direction",
        2,
        "Define strategic direction, service offerings, market positioning",
        "He has the full picture",
      ],
      [
        "Growth Strategy",
        2,
        "Identify new service opportunities, target markets, revenue streams",
        "The Managing Partner understands the growth agenda",
      ],
      [
        "Competitive Analysis",
        1,
        "Monitor competitors, industry trends, market shifts",
        "The company cannot react to a market it does not understand",
      ],
      [
        "Partnership Strategy",
        1,
        "Determine when to partner, who to partner with, and how to structure partnerships",
        "Partnerships can accelerate growth - or destroy it",
      ],
    ],
  ],
  [
    "Brand & Market Positioning",
    [
      [
        "Brand Identity",
        2,
        "Define and protect brand voice, visual identity, and market positioning",
        "The brand is the most valuable intangible asset",
      ],
      [
        "Marketing Strategy",
        2,
        "Oversee social media, website, content marketing, and thought leadership",
        "The market cannot know CyneForm if no one builds visibility",
      ],
      [
        "Market Intelligence",
        1,
        "Track industry trends, competitor activity, and client needs",
        "The Managing Partner must know what the market wants",
      ],
      [
        "Brand Consistency",
        1,
        "Ensure every touch point reflects the brand",
        "Inconsistency erodes trust",
      ],
    ],
  ],
  [
    "Business Development & Client Acquisition",
    [
      [
        "Employees’/Contractors’ Management",
        2,
        "Recruit, train, motivate, track contractors, and set targets",
        "They are the revenue engine - but they need a driver",
      ],
      [
        "Lead Qualification",
        1,
        "Review generated leads and determine which are worth pursuing",
        "Not every lead is a good lead",
      ],
      [
        "Proposal Development",
        1,
        "Create proposals that reflect CyneForm’s value and brand",
        "The proposal is where the deal is won or lost",
      ],
      [
        "Deal Closing & Script Drafting",
        2,
        "Lead high-stakes pitches, negotiate terms, and close enterprise deals",
        "The Managing Partner is the closer",
      ],
      [
        "Strategic Client Relationships",
        1,
        "Build trust with senior clients; act as escalation point; drive retention",
        "Trust is the foundation of every sustainable commercial outcome",
      ],
    ],
  ],
  [
    "Creative Direction & Quality Control",
    [
      ["Creative Vision", 2, "Set the creative standard for all work", "The standard is the brand"],
      [
        "Quality Control",
        2,
        "Review deliverables before they reach the client",
        "The Managing Partner is the last line of defense",
      ],
      [
        "Client Alignment",
        1,
        "Ensure work aligns with client business objectives",
        "Creative work that does not serve the client is self-indulgence",
      ],
    ],
  ],
  [
    "Operations & Administration",
    [
      [
        "Project Management",
        2,
        "Maintain project timelines, calendars, and delivery schedules",
        "Projects fail when no one manages the timeline",
      ],
      [
        "Administrative Systems",
        1,
        "Manage shared calendars, document storage, and communication channels",
        "Chaos is the enemy of creativity",
      ],
      [
        "Tracking",
        1,
        "Maintain the points system, verify activities, and calculate payouts",
        "The compensation system is complex",
      ],
      [
        "Process Design",
        1,
        "Create and refine the processes that make the business run",
        "A business without processes is a hobby",
      ],
    ],
  ],
  [
    "Financial Governance & Commercial Oversight",
    [
      [
        "P&L Management",
        2,
        "Track revenue, expenses, and profitability",
        "The Managing Partner understands commercial health",
      ],
      [
        "Budget Management",
        1,
        "Set budgets for projects, marketing, and operations",
        "Without budgets, spending spirals",
      ],
      [
        "Pricing Strategy",
        1,
        "Determine pricing, negotiate terms, and protect margins",
        "The company must charge what it is worth",
      ],
      [
        "Cash Flow Management",
        1,
        "Monitor cash flow, manage receivables, and meet obligations",
        "Cash flow is the lifeblood of a small business",
      ],
    ],
  ],
  [
    "Partnership Governance & Alignment",
    [
      [
        "Partner Alignment",
        2,
        "Ensure partners are aligned on strategy, roles, and expectations",
        "Misalignment destroys partnerships",
      ],
      [
        "Dispute Resolution",
        1,
        "Mediate disagreements and facilitate difficult conversations",
        "Conflicts are inevitable",
      ],
      [
        "Role Clarity",
        1,
        "Define and communicate each partner’s responsibilities",
        "Ambiguity breeds resentment",
      ],
    ],
  ],
  [
    "Technology & Future-Fit Leadership",
    [
      [
        "AI & Technology Strategy",
        1,
        "Understand strategic implications of AI and emerging technology",
        "The industry is changing",
      ],
      [
        "Systems Oversight",
        1,
        "Oversee development of proprietary systems",
        "Systems are the leverage that allows scaling",
      ],
      [
        "Future-Readiness",
        1,
        "Keep the company abreast of global developments",
        "The Managing Partner is the window to the future",
      ],
    ],
  ],
  [
    "Operational Addendum Responsibilities",
    [
      [
        "Email & Communications Management",
        1,
        "Inbox command, client correspondence, vendor liaison, and contractor communication",
        "Email is the primary record of client commitments",
      ],
      [
        "Social Media & Digital Presence",
        1,
        "Content strategy, creation, community management, and analytics",
        "The brand cannot be built on random posts",
      ],
      [
        "Contract & Legal Document Formation",
        1,
        "Client contracts, agreements, partnership documents, and vendor agreements",
        "Legal ambiguity is a business risk",
      ],
      [
        "Tax Records & Compliance",
        1,
        "Record keeping, eTIMS, tax filing, financial records",
        "Tax compliance is not optional - it is the price of doing business",
      ],
    ],
  ],
];

const pik: readonly SeedCategory[] = [
  [
    "Production Leadership & On-Site Command",
    [
      [
        "On-Site Direction",
        3,
        "Lead all on-site production for videography, photography, and livestreaming",
        "The shoot is where the project succeeds or fails. 3PIKMEDIA is the commander on the ground",
      ],
      [
        "Shot Planning & Execution",
        2,
        "Translate creative briefs into shot lists, camera setups, lighting plans, audio configurations",
        "Without a plan, the shoot becomes chaos. 3PIKMEDIA creates the plan and executes it",
      ],
      [
        "Talent & Subject Direction",
        1,
        "Guide on-camera talent, interview subjects, and event participants",
        "The difference between a good interview and a great one is the person asking the questions",
      ],
      [
        "Real-Time Problem Solving",
        2,
        "Address technical issues, lighting changes, equipment failures, and unexpected challenges",
        "Shoots are unpredictable. 3PIKMEDIA keeps the production moving when things go wrong",
      ],
      [
        "Quality Standards on Set",
        1,
        "Ensure every frame, every audio recording, and every livestream feed meets technical standards",
        "The shoot is the source of all final deliverables. Quality starts on set",
      ],
    ],
  ],
  [
    "Equipment Provision & Technical Resource Management",
    [
      [
        "Equipment Provision",
        3,
        "Provide all owned equipment: cameras, lenses, lighting, audio, gimbals, and supporting gear",
        "Without equipment, there is no production. 3PIKMEDIA’s gear is the capital that enables delivery",
      ],
      [
        "Equipment Maintenance",
        1,
        "Maintain, repair, and replace equipment as needed",
        "Equipment fails. 3PIKMEDIA ensures it doesn’t fail during a shoot",
      ],
      [
        "Equipment Deployment",
        1,
        "Select the right gear for each project based on creative requirements and budget",
        "Not every project needs the same equipment. 3PIKMEDIA makes the technical call",
      ],
      [
        "Equipment Storage & Transport",
        0.5,
        "Store, transport, and protect gear between and during projects",
        "Equipment is an asset. 3PIKMEDIA protects that asset",
      ],
      [
        "Technical Innovation",
        0.5,
        "Stay current with new technology, techniques, and industry standards",
        "Clients expect modern production. 3PIKMEDIA ensures CyneForm delivers it",
      ],
    ],
  ],
  [
    "Post-Production & Final Delivery",
    [
      [
        "Editing & Assembly",
        2,
        "Cut footage into a coherent narrative, select the best takes, assemble the final timeline",
        "The edit is where the story is told. 3PIKMEDIA shapes the narrative",
      ],
      [
        "Color Grading",
        1,
        "Apply color correction and grading to ensure visual consistency and aesthetic quality",
        "Color sets the mood. 3PIKMEDIA ensures it matches the creative vision",
      ],
      [
        "Audio Mixing",
        1,
        "Balance levels, clean up audio, integrate music and sound design",
        "Bad audio ruins good video. 3PIKMEDIA ensures the audio matches the visuals",
      ],
      [
        "Graphics & Effects",
        0.5,
        "Add titles, lower thirds, transitions, and visual effects as required",
        "Graphics elevate the production. 3PIKMEDIA integrates them seamlessly",
      ],
      [
        "Final Delivery",
        0.5,
        "Prepare deliverables in the correct formats for the client’s platforms and needs",
        "The final file is the product. 3PIKMEDIA ensures it is delivered correctly",
      ],
    ],
  ],
  [
    "Crew Coordination & Resource Management",
    [
      [
        "Crew Selection",
        1,
        "Identify and engage additional crew (assistants, second shooters, editors) as needed",
        "Not every project requires the same team. 3PIKMEDIA makes the call",
      ],
      [
        "Crew Coordination",
        1,
        "Manage crew schedules, responsibilities, and on-site logistics",
        "Crew chaos leads to missed shots, wasted time, and unhappy clients",
      ],
      [
        "Vendor Management",
        1,
        "Negotiate with external vendors for equipment rental, locations, and specialized services",
        "Vendors can make or break a production. 3PIKMEDIA manages them",
      ],
      [
        "Resource Allocation",
        1,
        "Allocate internal and external resources across concurrent projects",
        "Resources are finite. 3PIKMEDIA ensures they are used wisely",
      ],
    ],
  ],
  [
    "Technical Quality Control & Brand Protection",
    [
      [
        "Technical Review",
        1.5,
        "Review all deliverables for technical accuracy: resolution, frame rate, audio levels, color consistency",
        "Technical errors destroy credibility. 3PIKMEDIA catches them before the client does",
      ],
      [
        "Creative Alignment",
        1,
        "Ensure deliverables match the creative brief and the client’s expectations",
        "The work must be what was promised. 3PIKMEDIA verifies alignment",
      ],
      [
        "Brand Standards",
        1,
        "Ensure every deliverable reflects CyneForm’s quality standards",
        "The brand is only as good as its last deliverable. 3PIKMEDIA protects it",
      ],
      [
        "Client-Ready Delivery",
        0.5,
        "Confirm that all files are complete, correctly named, and formatted for delivery",
        "A technically perfect file that is delivered incorrectly is still a failure",
      ],
    ],
  ],
  [
    "Creative Translation & Feasibility Assessment",
    [
      [
        "Feasibility Assessment",
        1.5,
        "Evaluate creative concepts for technical and budgetary feasibility before they are sold to clients",
        "Ideas that cannot be executed profitably are not good ideas. 3PIKMEDIA provides the reality check",
      ],
      [
        "Technical Translation",
        1,
        "Convert creative briefs into technical specifications: shot lists, equipment requirements, crew needs, timelines",
        "The brief says ‘cinematic.’ 3PIKMEDIA says ‘these lenses, this lighting, this schedule’",
      ],
      [
        "Budget Consultation",
        1,
        "Advise on production costs, equipment requirements, and crew needs during proposal development",
        "Proposals that underestimate production costs destroy margins. 3PIKMEDIA prevents that",
      ],
      [
        "Alternative Solutions",
        0.5,
        "Propose technically equivalent but more efficient ways to achieve the creative vision",
        "Sometimes the best idea is not the most expensive one. 3PIKMEDIA finds the smarter path",
      ],
    ],
  ],
  [
    "Production Logistics & Risk Management",
    [
      [
        "Location Scouting & Management",
        1,
        "Identify, secure, and manage locations for shoots",
        "The wrong location kills the shoot. 3PIKMEDIA finds the right one",
      ],
      [
        "Permits & Compliance",
        0.5,
        "Obtain necessary permits, insurance, and compliance documentation for shoots",
        "Unpermitted shoots can be shut down. 3PIKMEDIA ensures compliance",
      ],
      [
        "Transport & Logistics",
        0.5,
        "Plan and manage transport of crew, equipment, and talent",
        "Logistics failures cost time and money. 3PIKMEDIA manages them",
      ],
      [
        "Health & Safety",
        0.5,
        "Ensure all on-site activities meet health and safety standards",
        "Safety is not optional. 3PIKMEDIA is responsible for the crew’s wellbeing",
      ],
      [
        "Risk Mitigation",
        0.5,
        "Identify potential risks (weather, equipment failure, schedule conflicts) and plan contingencies",
        "Problems happen. 3PIKMEDIA has a plan for when they do",
      ],
    ],
  ],
  [
    "Shared Partnership Responsibilities",
    [
      [
        "Major Decision Participation",
        1,
        "Agree on pricing changes, new service offerings, capital investments, brand direction",
        "Major decisions affect both partners equally",
      ],
      [
        "Financial Oversight",
        1,
        "Review financial records, project profitability, and partnership performance",
        "Transparency prevents suspicion",
      ],
      [
        "Strategic Projects",
        1,
        "Contribute to new service development, market expansion, brand evolution",
        "Strategic growth requires both strategic vision and operational reality",
      ],
      [
        "Dispute Resolution & Communication",
        1,
        "Participate in good faith negotiation, mediation, arbitration, and regular partner meetings",
        "Unresolved disputes destroy partnerships",
      ],
    ],
  ],
  [
    "The Invisible Work",
    [
      [
        "Equipment Preparation",
        1,
        "Check, clean, charge, pack, and test gear before every shoot",
        "A dead battery or missing cable can derail a shoot. 3PIKMEDIA prevents that",
      ],
      [
        "Location Scouting",
        1,
        "Visit venues, assess lighting conditions, plan camera positions before shoot day",
        "The shoot day is not the time to discover the location is wrong",
      ],
      [
        "Post-Production Grind",
        1,
        "Hours in the edit suite, refining cuts, fixing audio, color grading",
        "The client sees the final product. They do not see the hours it took",
      ],
      [
        "Problem Prevention & Skill Maintenance",
        1,
        "Anticipate what could go wrong, prepare solutions, learn new techniques, test new gear",
        "The best production problems are the ones that never happen",
      ],
    ],
  ],
];

export function validateResponsibilitySeed(): {
  scgPointsX100: number;
  threePikPointsX100: number;
  totalPointsX100: number;
} {
  for (const [code, categories, categoryTotals, total] of [
    ["SCG", scg, [6, 6, 7, 5, 5, 5, 4, 3, 4], 4500],
    ["3PIK", pik, [9, 6, 5, 4, 4, 4, 3, 4, 4], 4300],
  ] as const) {
    categories.forEach((category, index) => {
      const categoryPoints = category[1].reduce((sum, item) => sum + Math.round(item[1] * 100), 0);
      const expected = categoryTotals[index] ?? -1;
      if (categoryPoints !== expected * 100)
        throw new Error(
          `${code} category ${index + 1} totals ${categoryPoints / 100}, expected ${expected}`,
        );
    });
    const points = categories.reduce(
      (sum, category) => sum + category[1].reduce((n, item) => n + Math.round(item[1] * 100), 0),
      0,
    );
    if (points !== total)
      throw new Error(`${code} responsibility seed totals ${points}, expected ${total}`);
  }
  const scgShare = (4500 / 8800) * 100;
  const pikShare = (4300 / 8800) * 100;
  if (scgShare.toFixed(2) !== "51.14" || pikShare.toFixed(2) !== "48.86")
    throw new Error("Responsibility share self-check failed");
  return { scgPointsX100: 4500, threePikPointsX100: 4300, totalPointsX100: 8800 };
}

export async function seedPartners(connection: PoolConnection): Promise<boolean> {
  validateResponsibilitySeed();
  const [existing] = await connection.execute("SELECT id FROM responsibility_schemes LIMIT 1");
  if ((existing as { id: string }[]).length > 0) return false;
  const [adminRows] = await connection.execute(
    "SELECT u.id FROM users u JOIN roles r ON r.id=u.role_id WHERE r.code='super_admin' AND u.status='active' LIMIT 1",
  );
  const adminId = (adminRows as { id: string }[])[0]?.id;
  if (!adminId)
    throw new Error("Cannot seed responsibility scheme without an active Super Admin account");
  const partnerIds = new Map<string, string>();
  for (const partner of [
    { code: "SCG", name: "Managing Partner (SCG)", role: "Managing Partner", sort: 1 },
    { code: "3PIK", name: "3PIKMEDIA", role: "Production Partner", sort: 2 },
  ]) {
    const id = randomUUID();
    await connection.execute(
      "INSERT INTO partners (id,code,name,role_label,active,sort) VALUES (?,?,?,?,true,?)",
      [id, partner.code, partner.name, partner.role, partner.sort],
    );
    partnerIds.set(partner.code, id);
  }
  const schemeId = randomUUID();
  await connection.execute(
    "INSERT INTO responsibility_schemes (id,version,status,reason,created_by,activated_by,activated_at,effective_from) VALUES (?,1,'active','Initial structure from DEV_COMP.pdf',?,?,CURRENT_TIMESTAMP(3),CURRENT_TIMESTAMP(3))",
    [schemeId, adminId, adminId],
  );
  for (const [code, categories] of [
    ["SCG", scg],
    ["3PIK", pik],
  ] as const) {
    const partnerId = partnerIds.get(code);
    if (!partnerId) throw new Error(`Missing seeded partner ${code}`);
    for (const [categoryIndex, [category, items]] of categories.entries()) {
      for (const [itemIndex, [name, points, entails, rationale]] of items.entries()) {
        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_|_$/g, "")
          .slice(0, 60);
        await connection.execute(
          "INSERT INTO responsibility_items (id,scheme_id,partner_id,category_code,category_name,category_sort,item_code,name,points_x100,entails,rationale,sort,active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,true)",
          [
            randomUUID(),
            schemeId,
            partnerId,
            `c${categoryIndex + 1}`,
            category,
            categoryIndex + 1,
            `${code.toLowerCase()}_${slug}`,
            name,
            Math.round(points * 100),
            entails,
            rationale,
            itemIndex + 1,
          ],
        );
      }
    }
  }
  return true;
}
