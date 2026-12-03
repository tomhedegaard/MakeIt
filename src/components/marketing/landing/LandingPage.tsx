import ThemeScope from "@/components/ui/ThemeScope";
import LandingNav from "./LandingNav";
import LandingHero from "./LandingHero";
import MotorStory from "./MotorStory";
import ChapterTrain from "./ChapterTrain";
import ChapterFood from "./ChapterFood";
import ChapterHeart from "./ChapterHeart";
import ChapterMind from "./ChapterMind";
import AppRack from "./AppRack";
import CrewAlone from "./CrewAlone";
import LandingMunk from "./LandingMunk";
import CrewPlates from "./CrewPlates";
import Voices from "./Voices";
import AccessPanel from "./AccessPanel";
import LandingFaq from "./LandingFaq";
import LandingFooter from "./LandingFooter";
import AskHq from "./AskHq";

/**
 * The landing in Glas og Grafit (DESIGN.md): always light, with Grafit
 * blocks where the content is night. The hero opens four doors; each system then gets its own
 * chapter in its domain colour (owner decision 2026-10-05), the motor
 * explains the morning, and the crew closes: not alone, then the road
 * from first session to coach. The FAQ answers the last doubts before the
 * dark access panel, so the page ends on the decision, not on admin.
 */
export default function LandingPage() {
  return (
    <ThemeScope theme="glas" lys className="flex-1 flex flex-col">
      <LandingNav />
      <main className="relative z-10 flex-1">
        <LandingHero />
        <ChapterTrain />
        <ChapterFood />
        <ChapterHeart />
        <MotorStory />
        <ChapterMind />
        <AppRack />
        <CrewAlone />
        <CrewPlates />
        <LandingMunk />
        <Voices />
        <LandingFaq />
        <AccessPanel />
      </main>
      <LandingFooter />
      <AskHq />
    </ThemeScope>
  );
}
