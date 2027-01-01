export type {
  PartnerCreateInput,
  PartnerUpdateInput,
  ResponsibilityActivateInput,
  ResponsibilityDraftCreateInput,
  ResponsibilityDraftUpdateInput,
  ResponsibilityItemInput,
} from "@cyneform/validators";

export interface ResponsibilityPartnerTotal {
  partnerId: string;
  code: string;
  name: string;
  pointsX100: number;
  shareBp: number;
}
