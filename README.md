# 교수님머리뽑기

75분 강의(75초 타이머) 동안 교수님 몰래 머리카락을 뽑아 **성적 협상(A+)**하거나 **에브리타임 암시장**에 파는 로우폴리 3D 웹 게임입니다. (모바일·아이패드 사파리 터치 · PC 마우스 겸용)

- 플레이 링크: https://dongwan-kim-khan.github.io/prof-hair/

## 게임 방법
1. **[수업 들어가기]**: 1인칭 시점으로 301호 강의실 문을 열고 입장합니다.
2. **자리 선택 (1회)**:
   - **앞자리 (위험↑ · 고수익)**: 코앞 뒤통수 가닥을 위로 쓱 당겨 뽑습니다. 경고가 뜨면 즉시 손을 떼세요.
   - **뒷자리 (망원경 · 긴 집게팔)**: `[🔭 망원경 켜기]`로 줌인 후 조준점을 맞춰 탭하면 교실 뒤에서 3D 긴 집게팔이 뻗어나가 뽑아 옵니다.
3. **책상 위 3D 아이패드 (에타 암시장 · 상점 · 도감)**:
   - 책상 위 아이패드를 탭하면 실시간 변동 시세 판매, 실시간 드립 피드, 아이템 3종 구매, 엔딩 도감(8종)을 이용할 수 있습니다.
4. **75초 타이머 (`09:00 → 10:15`)**:
   - `55초`부터 스퍼트 구간에 진입하며 시세가 폭등합니다.
   - `10가닥+`부터 조기 협상이 가능하고, 종 치기 전 `50가닥` 무적발 완주 시 히든 루트가 열립니다.

## 로컬 실행
```bash
python serve.py
# http://localhost:8780 접속 (같은 와이파이 아이패드 테스트: python serve.py 8780 --lan)
```

## URL 파라미터
- `?challenge=48&grade=A%2B&t=61.4` : 친구 도전장 배너 및 승패 비교
- `?prof=hothead|crybaby|wig` : 교수님 성향 지정 플레이

## 오픈소스·효과음 라이선스
- Three.js r170 (`vendor/LICENSE-three.txt`, MIT License)
- ZzFX v1.4.0 (`vendor/LICENSE-zzfx.txt`, MIT License)
- UI Bubble Pop (`assets/LICENSE-cc0.txt`, CC0 1.0 Public Domain)
- "Fluffing a Duck" by Kevin MacLeod (`assets/LICENSE-bgm.txt`, CC BY 4.0)
- Noto Sans KR · Black Han Sans · Teko (`fonts/OFL-*.txt`, SIL Open Font License 1.1)
