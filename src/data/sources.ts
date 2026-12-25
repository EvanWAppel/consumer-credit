// "Sources and simplifications", ported verbatim from the legacy page, in its order. Each
// entry is plain text and links, rendered as one list item.
import { deepFreeze } from "./freeze";

export type SourcePart = string | { readonly text: string; readonly href: string };

export const SOURCES: readonly (readonly SourcePart[])[] = deepFreeze<SourcePart[][]>([
  [
    "Card rate for good credit, 22.36%, and the 11.90% bank rate on two-year personal loans, used here for excellent credit: ",
    { text: "Federal Reserve G.19", href: "https://www.federalreserve.gov/releases/g19/current/" },
    ", August 2026. Card and personal loan rates for other scores are estimates placed around these.",
  ],
  [
    "Used-car rates by credit score: ",
    {
      text: "Experian",
      href: "https://www.experian.com/blogs/ask-experian/average-car-loan-interest-rates-by-credit-score/",
    },
    ', second quarter of 2026. "Poor" uses its subprime tier, 501 to 600.',
  ],
  [
    "Store card rate, about 31%: ",
    {
      text: "CFPB card market report",
      href: "https://files.consumerfinance.gov/f/documents/cfpb_consumer-credit-card-market-report_2025-12.pdf",
    },
    ", 2024 average for private label cards.",
  ],
  [
    "Pay-in-4 merchant fees, partner income and processing: ",
    {
      text: "CFPB, 2021 data",
      href: "https://files.consumerfinance.gov/f/documents/cfpb_buy-now-pay-later-market-trends-consumer-impacts_report_2022-09.pdf",
    },
    ". Late fee of about $10 and the 1.8% charge-off rate: ",
    {
      text: "CFPB, 2023 data",
      href: "https://files.consumerfinance.gov/f/documents/cfpb_bnpl-market-report_2025-12.pdf",
    },
    ".",
  ],
  [
    "Payday fee of $15 per $100 and the 20% default share: ",
    {
      text: "CFPB research",
      href: "https://files.consumerfinance.gov/f/documents/Payday_Loans_Highlights_From_CFPB_Research.pdf",
    },
    ". Store costs are estimated from an older ",
    {
      text: "FDIC working paper",
      href: "https://www.fdic.gov/analysis/cfr/working-papers/2005/2005-09.pdf",
    },
    ".",
  ],
  [
    "Rewards of 1.5 cents per dollar spent: ",
    {
      text: "Federal Reserve note",
      href: "https://www.federalreserve.gov/econres/notes/feds-notes/credit-card-profitability-20220909.html",
    },
    ", end of 2021. The 1.8% interchange rate is an estimate.",
  ],
  [
    "Bad debt sold for about 8 cents per dollar: ",
    {
      text: "FTC study",
      href: "https://www.ftc.gov/sites/default/files/documents/public_events/life-debt-data-integrity-debt-collection/debtbuyingreport.pdf",
    },
    " of debt under three years old, 2013. Real recoveries can be higher when the lender collects the debt itself.",
  ],
  [
    "Origination fees sit within the 0% to 8% range that ",
    { text: "one large online lender", href: "https://www.happen.com/personal-loan/rates-fees" },
    " quotes.",
  ],
  [
    "The car is assumed to cost what you borrowed, lose 20% of its value in the first year and 15% a year after, and sell at auction for 60% of what is left. Repossession and sale cost $900.",
  ],
  [
    "Interest is worked out monthly. Card minimums are 1% of the balance plus interest, at least $40. Late fees are $32 on cards, then $43 for repeats while you are in default. Taxes, inflation, lawsuits and the time value of money are left out.",
  ],
]);
