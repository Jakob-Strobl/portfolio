import { createSignal } from "solid-js";

import { CARD_CONTENT_DELAY_MS, cardEntranceDelay } from "~/components/shadow/entrance";
import Shadow from "~/components/shadow/shadow";
import CollapsibleSummary from "~/components/collapsible-summary";

import { CertificatesSection } from "./+certificates";
import { UpittEducationSection } from "./+pitt-education";
import { YonseiEducationSection } from "./+yonsei-education";

export const EducationSection = () => {
  const [isEducationExpanded, setIsEducationExpanded] = createSignal(false);

  return (
    <>
      <Shadow warmupDelayMs={cardEntranceDelay(3)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
        <details class="group min-w-0 w-full" onToggle={(event) => setIsEducationExpanded(event.currentTarget.open)}>
          <CollapsibleSummary label="View education details">
            <div id="education-details" class="space-y-4">
              {UpittEducationSection(isEducationExpanded)}
              <hr class="border-white/10" />
              {YonseiEducationSection(isEducationExpanded)}
            </div>
          </CollapsibleSummary>
        </details>
      </Shadow>
      <Shadow warmupDelayMs={cardEntranceDelay(4)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
        {CertificatesSection()}
      </Shadow>
    </>
  );
};
