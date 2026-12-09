import { describe, expect, it } from "vitest";
import { FOLLOW_THRESHOLD_PX, shouldFollowScroll } from "@/components/chat/auto-scroll";

/** Builds the measurements from the distance to the end (scrollHeight - scrollTop - clientHeight). */
function at(distanceToBottom: number, clientHeight = 600, scrollHeight = 3000) {
  return { scrollHeight, clientHeight, scrollTop: scrollHeight - clientHeight - distanceToBottom };
}

describe("shouldFollowScroll", () => {
  it("tolerância é de 64px (cerca de duas linhas)", () => {
    expect(FOLLOW_THRESHOLD_PX).toBe(64);
  });

  it("segue quando está exatamente no fim", () => {
    expect(shouldFollowScroll(at(0))).toBe(true);
  });

  it("segue com sobra fracionária do celular (0,5px)", () => {
    expect(shouldFollowScroll(at(0.5))).toBe(true);
  });

  it("segue até o limite da tolerância, inclusive", () => {
    expect(shouldFollowScroll(at(FOLLOW_THRESHOLD_PX))).toBe(true);
  });

  it("para de seguir logo depois da tolerância", () => {
    expect(shouldFollowScroll(at(FOLLOW_THRESHOLD_PX + 1))).toBe(false);
  });

  it("para de seguir quando o usuário subiu para reler", () => {
    expect(shouldFollowScroll(at(500))).toBe(false);
    expect(shouldFollowScroll({ scrollHeight: 3000, clientHeight: 600, scrollTop: 0 })).toBe(false);
  });

  it("segue quando o conteúdo ainda cabe na tela (sem rolagem)", () => {
    expect(shouldFollowScroll({ scrollHeight: 400, clientHeight: 600, scrollTop: 0 })).toBe(true);
  });

  it("segue no 'quique' do iOS além do fim (distância negativa)", () => {
    expect(shouldFollowScroll(at(-30))).toBe(true);
  });

  it("a tolerância é fixa em px, não proporcional à altura da tela", () => {
    expect(shouldFollowScroll(at(100, 2000, 6000))).toBe(false);
  });
});
