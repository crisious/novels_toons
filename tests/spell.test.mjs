import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkText, fixAll } from "../src/lib/spell.js";

describe("Korean spell checker — true positives", () => {
  it("catches and fixes common spelling mistakes", () => {
    assert.equal(fixAll("몇일 뒤에 갈께요."), "며칠 뒤에 갈게요.");
    assert.equal(fixAll("그러면 안되요."), "그러면 안 돼요.");
    assert.equal(fixAll("그는 할수있다고 말했다."), "그는 할 수 있다고 말했다.");
    assert.equal(fixAll("금새 설겆이를 마쳤다."), "금세 설거지를 마쳤다.");
    assert.equal(fixAll("그건 내 역활이 아니예요."), "그건 내 역할이 아니에요.");
    assert.equal(fixAll("그의 마지막 바램이었다."), "그의 마지막 바람이었다.");
    assert.equal(fixAll("다 잘 될 거에요."), "다 잘 될 거예요.");
    assert.equal(fixAll("이미 다 됬어."), "이미 다 됐어.");
  });

  it("catches genuine '-ㄹ 때' spacing errors", () => {
    assert.equal(fixAll("밥을 먹을때 조용히 했다."), "밥을 먹을 때 조용히 했다.");
    assert.equal(fixAll("집에 갈때는 우산을 챙겨라."), "집에 갈 때는 우산을 챙겨라.");
    assert.equal(fixAll("시간이 있을때도 쉬지 않았다."), "시간이 있을 때도 쉬지 않았다.");
    assert.equal(fixAll("네가 돌아올때까지 기다릴게."), "네가 돌아올 때까지 기다릴게.");
    assert.equal(fixAll("그녀가 웃을때마다 마음이 놓였다."), "그녀가 웃을 때마다 마음이 놓였다.");
    assert.equal(fixAll("무언가 할때 집중해야 한다."), "무언가 할 때 집중해야 한다.");
  });

  it("catches genuine adverb '구지' → '굳이'", () => {
    assert.equal(fixAll("구지 그렇게까지 할 필요는 없다."), "굳이 그렇게까지 할 필요는 없다.");
    assert.equal(fixAll("구지 가야 하나요?"), "굳이 가야 하나요?");
    assert.equal(fixAll("구지, 안 해도 괜찮아."), "굳이, 안 해도 괜찮아.");
  });

  it("catches genuine '-ㄹ께(요)' verb ending typos including '-들께'", () => {
    assert.equal(fixAll("내일 직접 만들께."), "내일 직접 만들게.");
    assert.equal(fixAll("금방 만들께요."), "금방 만들게요.");
    assert.equal(fixAll("옆에서 조금 거들께."), "옆에서 조금 거들게.");
    assert.equal(fixAll("다시는 안 건들께요."), "다시는 안 건들게요.");
    assert.equal(fixAll("지금 바로 드릴께요."), "지금 바로 드릴게요.");
    assert.equal(fixAll("내가 먼저 할께."), "내가 먼저 할게.");
    assert.equal(fixAll("무거운 짐은 내가 들께요."), "무거운 짐은 내가 들게요.");
    assert.equal(fixAll("끝까지 붙들께."), "끝까지 붙들게.");
  });
});

describe("Korean spell checker — false positive regression guards", () => {
  it("does not split compound nouns and fixed words ending in '때'", () => {
    const safeSentences = [
      "바닷가 물때를 확인하고 출발했다.",
      "오늘은 물때는 맞지만 바람이 거세다.",
      "밀물때에 배를 띄워야 안전하다.",
      "썰물때도 갯벌에 들어가지 마라.",
      "물때마다 조수 간만의 차가 달라진다.",
      "제때 도착해서 다행이다.",
      "제때는 꼭 약을 챙겨 먹어라.",
      "한때는 나도 검사를 꿈꿨다.",
      "그때의 기억이 선명하다.",
      "이때까지 아무도 몰랐다.",
      "저때는 정말 추웠다.",
      "책에 손때가 묻어 있었다.",
      "바닥의 기름때를 닦아냈다.",
      "가을때의 산은 단풍으로 붉다.",
      "겨울때는 눈이 많이 내린다.",
    ];
    for (const sentence of safeSentences) {
      const issues = checkText(sentence).filter((i) => i.level !== "style");
      assert.equal(issues.length, 0, `unexpected false positive in "${sentence}": ${JSON.stringify(issues)}`);
      assert.equal(fixAll(sentence), sentence);
    }
  });

  it("does not falsely rewrite '구지' inside compounds, proper nouns, or non-adverb positions", () => {
    const safeSentences = [
      "달성군 구지면으로 향했다.",
      "구지봉 정상에서 바라본 풍경이 장관이었다.",
      "옛 노래 구지가를 읊었다.",
      "구지뽕 나무 아래에 앉았다.",
      "연구지 발간을 준비하고 있다.",
      "영구지 보전을 결정했다.",
      "1구지 조사 보고서를 제출했다.",
      "구지-1 구역을 점검했다.",
      "구지(龜旨)는 신화에 나오는 지명이다.",
      "그의 고향은 구지.",
    ];
    for (const sentence of safeSentences) {
      const issues = checkText(sentence).filter((i) => i.level !== "style");
      assert.equal(issues.length, 0, `unexpected false positive in "${sentence}": ${JSON.stringify(issues)}`);
      assert.equal(fixAll(sentence), sentence);
    }
  });

  it("does not falsely rewrite honorific plural particle '~들께'", () => {
    const safeSentences = [
      "끝까지 읽어 주신 독자님들께 감사드립니다.",
      "그동안 함께해 주신 분들께 인사 올립니다.",
      "고향에 계신 가족들께 안부를 전했다.",
      "마을 어르신들께 먼저 절을 올렸다.",
      "자리에 모인 여러분들께 말씀드립니다.",
      "가르침을 주신 선생님들께 편지를 썼다.",
      "찾아와 주신 손님들께 따뜻한 차를 내어 드렸다.",
      "후손들께 물려줄 기록을 남겼다.",
      "남편들께도 미리 연락을 넣어 두었다.",
      "아들께 전할 선물을 챙겼다.",
      "누구에게 보냈나요? 가족들께요.",
    ];
    for (const sentence of safeSentences) {
      const issues = checkText(sentence).filter((i) => i.level !== "style");
      assert.equal(issues.length, 0, `unexpected false positive in "${sentence}": ${JSON.stringify(issues)}`);
      assert.equal(fixAll(sentence), sentence);
    }
  });

  it("marks ellipsis normalization as style level without crashing on empty input", () => {
    assert.deepEqual(checkText(""), []);
    const issues = checkText("잠시만...");
    assert.equal(issues.length, 1);
    assert.equal(issues[0].level, "style");
    assert.equal(issues[0].suggestion, "…");
  });
});
