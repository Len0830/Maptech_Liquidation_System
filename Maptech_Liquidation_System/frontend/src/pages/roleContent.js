export const roleLabels = {
  admin: "Administrator",
  employee: "Employee",
  dept_head: "Department Head",
  finance: "Finance / Accounting",
  auditor: "Auditor",
};

const pageContent = {
  admin: {
    dashboard: {
      title: "Administrator Dashboard",
      description: "System-wide liquidation, cash advance, and employee overview.",
      recentTitle: "Recent Liquidation Records",
    },
    liquidations: {
      title: "All Liquidation Records",
      description: "Review liquidation activity across the organization.",
      formTitle: "Create a Liquidation Draft",
      listTitle: "Organization Liquidations",
    },
    employees: {
      title: "Employee Directory",
      description: "Review employee accounts and their assigned roles.",
      focus: "Administrator view",
      detail: "Use this area for organization-wide employee profile oversight.",
    },
    cashAdvances: {
      title: "Cash Advance Overview",
      description: "Monitor cash advance requests and their current status.",
      focus: "Organization-wide view",
      detail: "Review requests across employee accounts.",
    },
    documents: {
      title: "Supporting Document Review",
      description: "Review documents attached to liquidation records.",
      focus: "Administrator view",
      detail: "Keep supporting files associated with the correct liquidation record.",
    },
    reports: {
      title: "System Reports",
      description: "Review organization-wide liquidation activity and outcomes.",
      focus: "Organization-wide summaries",
      detail: "Use the reports area to monitor overall workflow activity.",
    },
  },
  employee: {
    dashboard: {
      title: "My Dashboard",
      description: "Track your liquidation drafts, submissions, and cash advances.",
      recentTitle: "My Recent Liquidations",
    },
    liquidations: {
      title: "My Liquidations",
      description: "Prepare and track your own liquidation records.",
      formTitle: "Create My Liquidation Draft",
      listTitle: "My Liquidation History",
    },
    employees: {
      title: "Employee Directory",
      description: "View employee profile information.",
      focus: "Employee view",
      detail: "This area contains employee profile information relevant to your work.",
    },
    cashAdvances: {
      title: "My Cash Advances",
      description: "Track your cash advance requests and disbursements.",
      focus: "Personal requests",
      detail: "Requests shown here are associated with your employee account.",
    },
    documents: {
      title: "My Supporting Documents",
      description: "Keep track of documents for your liquidation records.",
      focus: "Personal records",
      detail: "Attach receipts and other supporting files to the appropriate liquidation.",
    },
    reports: {
      title: "My Reports",
      description: "Review a summary of your own liquidation activity.",
      focus: "Personal summaries",
      detail: "Use this area to follow your submissions and settlement outcomes.",
    },
  },
  dept_head: {
    dashboard: {
      title: "Department Head Dashboard",
      description: "Follow cash advance requests and liquidation workflow activity.",
      recentTitle: "Recent Liquidation Activity",
    },
    liquidations: {
      title: "Liquidation Activity",
      description: "Review liquidation records relevant to department operations.",
      formTitle: "Create a Liquidation Draft",
      listTitle: "Liquidation Records",
    },
    employees: {
      title: "Department Employee Directory",
      description: "Review employee profiles and department assignments.",
      focus: "Department overview",
      detail: "Use employee information to support department operations.",
    },
    cashAdvances: {
      title: "Cash Advance Requests",
      description: "Review requests from your department and approve or reject pending items.",
      focus: "Department review",
      detail: "A reason is required when rejecting a request.",
    },
    documents: {
      title: "Supporting Documents",
      description: "Review supporting files associated with liquidation activity.",
      focus: "Department records",
      detail: "Keep required documentation together with the related transaction.",
    },
    reports: {
      title: "Department Reports",
      description: "Review liquidation and cash advance activity for operations.",
      focus: "Department summaries",
      detail: "Use reports to follow request and liquidation status.",
    },
  },
  finance: {
    dashboard: {
      title: "Finance Dashboard",
      description: "Prioritize submitted liquidations, settlement, and audit handoff.",
      recentTitle: "Finance Workflow",
    },
    liquidations: {
      title: "Finance Liquidation Queue",
      description: "Review and track submitted liquidation records through finance processing.",
      formTitle: "Create a Liquidation Draft",
      listTitle: "Liquidation Processing Queue",
    },
    employees: {
      title: "Employee Directory",
      description: "Review employee details relevant to finance processing.",
      focus: "Finance reference",
      detail: "Use employee details to verify liquidation and cash advance records.",
    },
    cashAdvances: {
      title: "Cash Advance Disbursements",
      description: "Record the actual disbursement date and amount for approved requests.",
      focus: "Finance processing",
      detail: "Only approved requests can be marked as disbursed.",
    },
    documents: {
      title: "Finance Supporting Documents",
      description: "Check supporting files while processing liquidation records.",
      focus: "Finance review",
      detail: "Verify that records include the supporting documentation needed for processing.",
    },
    reports: {
      title: "Finance Reports",
      description: "Review liquidation, settlement, and cash advance activity.",
      focus: "Finance summaries",
      detail: "Follow pending reviews, settlements, and audit handoffs.",
    },
  },
  auditor: {
    dashboard: {
      title: "Audit Dashboard",
      description: "Focus on liquidations awaiting audit and completed audit decisions.",
      recentTitle: "Audit Queue",
    },
    liquidations: {
      title: "Liquidations for Audit",
      description: "Review liquidation records and their supporting information.",
      formTitle: "Create a Liquidation Draft",
      listTitle: "Audit Liquidation Records",
    },
    employees: {
      title: "Employee Directory",
      description: "Reference employee details when reviewing records.",
      focus: "Audit reference",
      detail: "Use employee profile information to support transaction review.",
    },
    cashAdvances: {
      title: "Cash Advance Records",
      description: "Review cash advance details associated with audit work.",
      focus: "Audit reference",
      detail: "Compare supporting records with the related transaction.",
    },
    documents: {
      title: "Audit Supporting Documents",
      description: "Review the evidence attached to liquidation records.",
      focus: "Audit review",
      detail: "Check receipts and other supporting files against the liquidation details.",
    },
    reports: {
      title: "Audit Reports",
      description: "Review liquidation statuses and audit outcomes.",
      focus: "Audit summaries",
      detail: "Use reports to follow records awaiting audit and completed review.",
    },
  },
};

export function getRolePageContent(page, role) {
  return pageContent[role]?.[page] ?? pageContent.employee[page];
}
