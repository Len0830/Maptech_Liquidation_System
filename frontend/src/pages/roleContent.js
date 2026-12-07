export const roleLabels = {
  admin: "Administrator",
  employee: "Employee",
  accounting_staff: "Accounting Staff",
};

const pageContent = {
  admin: {
    dashboard: {
      title: "Administrator Dashboard",
      description: "Manage employee accounts and monitor organization records.",
      recentTitle: "Recent Liquidation Records",
    },
    liquidations: {
      title: "All Liquidation Records",
      description: "Review liquidation activity across the organization.",
      formTitle: "Create a Liquidation Draft",
      listTitle: "Organization Liquidations",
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
      detail: "Monitor overall workflow activity.",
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
  },
  accounting_staff: {
    dashboard: {
      title: "Accounting Staff Dashboard",
      description: "Review employee submissions, supporting receipts, and liquidation reports.",
      recentTitle: "Accounting Review Queue",
    },
    liquidations: {
      title: "Liquidation Review",
      description: "Check submitted expenses, verify amounts, and approve or return liquidations.",
      formTitle: "Create a Liquidation Draft",
      listTitle: "Liquidation Review Queue",
    },
    cashAdvances: {
      title: "Cash Advance Review",
      description: "Review cash advance requests, record disbursements, and track their status.",
      focus: "Accounting review",
      detail: "A reason is required when rejecting a request.",
    },
    documents: {
      title: "Supporting Document Review",
      description: "Check receipts and other documents attached to liquidation records.",
      focus: "Accounting review",
      detail: "Verify supporting documents against the submitted expenses.",
    },
    reports: {
      title: "Financial and Liquidation Reports",
      description: "Review financial summaries, liquidation activity, and workflow outcomes.",
      focus: "Accounting summaries",
      detail: "Track submissions, settlements, and approvals.",
    },
  },
};

export function getRolePageContent(page, role) {
  return pageContent[role]?.[page] ?? pageContent.employee[page];
}
