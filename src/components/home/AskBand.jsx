import AskPanel from "../AskPanel.jsx";
import TrendingList from "./TrendingList.jsx";

/** The AI agent beside today's most-searched coins. The agent itself is the unchanged AskPanel. */
export default function AskBand() {
  return (
    <div className="askband">
      <div className="wrap askband__grid">
        <div className="askband__main">
          <p className="eyebrow">Ask in plain English</p>
          <AskPanel />
          <p className="askband__note">Answers are worked out from the same live prices you see on this page, not made up by the model.</p>
        </div>
        <TrendingList />
      </div>
    </div>
  );
}
