import { CARD_CONTENT_DELAY_MS, cardEntranceDelay } from "../../components/shadow/entrance";
import Shadow from "../../components/shadow/shadow";
import TimelineLayout from "../../layouts/timeline-layout";
import { PAGE_ANCHOR_SCROLL_MARGIN, PAGE_SECTION_ATTRIBUTE, SectionNav } from "~/components/page-bar";
import { LevelUpSection } from "./sections/+level-up";
import { CoxAutomotiveSection } from "./sections/+cox-automotive";
import { UpittTaSection } from "./sections/+pitt-ta";
import { EducationSection } from "./sections/+education";
import { PolishPicSection } from "./sections/+polish-pic";
import { WebcamSandboxSection } from "./sections/+webcam-sandbox";
import { ExclaimSection } from "./sections/+exclaim";
import { TimedatSection } from "./sections/+timedat";
import { SkillsSection } from "./sections/+skills";
import Seo from "~/components/seo";
import { PRODUCT_ENTITIES } from "~/data/seo";

const SECTIONS = [
  { id: "work", label: "Work" },
  { id: "education", label: "Education" },
  { id: "skills", label: "Skills" },
  { id: "projects", label: "Projects" },
] as const;

/** Where a section starts: the jump target for the page bar. */
function sectionAnchor(id: (typeof SECTIONS)[number]["id"]) {
  return { id, [PAGE_SECTION_ATTRIBUTE]: id, class: PAGE_ANCHOR_SCROLL_MARGIN };
}

export default function Experience() {
  return (
    <>
      <Seo
        title="Experience & Projects | Jakob Strobl"
        description="Explore Jakob Strobl's professional experience, education, and projects across full-stack engineering, cloud infrastructure, and privacy-first product development."
        path="/experience"
        structuredData={PRODUCT_ENTITIES}
      />
      <TimelineLayout
        header={{ title: "Experience", subtitle: "Full-stack developer & indie builder" }}
        contentGap="gap-4"
        nav={<SectionNav label="Experience sections" sections={SECTIONS} />}
        content={
          <>
            <div {...sectionAnchor("work")}>
              <h2 class="experience-section-title">Professional Work</h2>
              <hr class="mt-2 border-night-300" />
            </div>
            <Shadow warmupDelayMs={cardEntranceDelay(0)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {LevelUpSection()}
            </Shadow>
            <Shadow warmupDelayMs={cardEntranceDelay(1)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {CoxAutomotiveSection()}
            </Shadow>
            <Shadow warmupDelayMs={cardEntranceDelay(2)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {UpittTaSection()}
            </Shadow>
            {/* Education: cards 3 and 4. */}
            <div {...sectionAnchor("education")}>
              <h2 class="experience-section-title">Education</h2>
              <hr class="mt-2 border-night-300" />
            </div>
            {EducationSection()}
            <div {...sectionAnchor("skills")}>
              <h2 class="experience-section-title">Technical Skills</h2>
              <hr class="mt-2 border-night-300" />
            </div>
            <Shadow warmupDelayMs={cardEntranceDelay(5)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {SkillsSection()}
            </Shadow>
            {/* Projects */}
            <div {...sectionAnchor("projects")}>
              <h2 class="experience-section-title">Project Highlights</h2>
              <hr class="mt-2 border-night-300" />
            </div>
            <Shadow warmupDelayMs={cardEntranceDelay(6)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {TimedatSection()}
            </Shadow>
            <Shadow warmupDelayMs={cardEntranceDelay(7)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {PolishPicSection()}
            </Shadow>
            <Shadow warmupDelayMs={cardEntranceDelay(8)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {WebcamSandboxSection()}
            </Shadow>
            <Shadow warmupDelayMs={cardEntranceDelay(9)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
              {ExclaimSection()}
            </Shadow>
          </>
        }
      ></TimelineLayout>
    </>
  );
}
