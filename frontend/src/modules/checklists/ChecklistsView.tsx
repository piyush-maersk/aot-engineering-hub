import { PixelMosaic, StatusPill } from "../../components/brand";

/** Reserved module: checklist templates/items are not defined yet (see blueprint 10.3 for the planned shape). */
export function ChecklistsView() {
  return (
    <section className="coming-soon">
      <PixelMosaic edge="top" seed={17} rows={3} cell={26} density={0.7} />
      <StatusPill tone="grey">Coming soon</StatusPill>
      <h2 className="serif">Checklists are coming soon.</h2>
      <p>
        This module is reserved. Once the checklist templates are agreed, each project will get checklist instances linked to its
        milestones and work packages, with completion tracked on the dashboard.
      </p>
    </section>
  );
}
