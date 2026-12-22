/** The template slots the deck already fills: every template the combo
 * requires, less the one slot the missing card fills. */
export function filledTemplates(
  combo: AlmostIncluded,
  missingSlot?: number,
): { template: Template; quantity: number }[] {
  return combo.requires
    .filter((r): r is Require & { template: Template } => !!r.template)
    .map((r) => ({
      template: r.template,
      quantity: r.quantity - (r.template.id === missingSlot ? 1 : 0),
    }))
    .filter((r) => r.quantity > 0);
}

export const templateLabel = ({
  template,
  quantity,
}: {
  template: Template;
  quantity: number;
}) => (quantity > 1 ? `${quantity}× ${template.name}` : template.name);
