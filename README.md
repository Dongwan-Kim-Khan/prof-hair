<p align="center">
  <img src="./assets/readme/hero.webp" width="100%" alt="교수님머리뽑기. 75초 강의 동안 앞자리에서 교수님 몰래 머리카락을 뽑는 로우폴리 3D 웹 게임. 왼쪽에 게임 제목, 오른쪽에 실제 게임 화면 두 장(강의실 첫 화면, 칠판 앞 교수님 뒤통수를 보며 뽑는 화면).">
</p>

<p align="center">
  75분 강의를 75초로 줄인 로우폴리 3D 웹 게임이에요.<br>
  앞자리에서 교수님 몰래 머리카락을 뽑아 <b>성적 협상(A+)</b>을 하거나,<br>
  수업이 끝나면 <b>에브리타임 암시장</b>에 팔아 휴학 자금을 모아요.
</p>

<p align="center">
  <a href="https://dongwan-kim-khan.github.io/prof-hair/"><b>바로 뽑으러 가기 &rarr; dongwan-kim-khan.github.io/prof-hair</b></a><br>
  설치할 것 없이 사파리·크롬에서 열면 돼요. 폰·아이패드는 터치, PC는 마우스로 해요. 소리를 켜 주세요.
</p>

<table>
<tr>
<td width="50%"><img src="./assets/readme/title.webp" width="100%" alt="첫 화면. 301호 강의실에 학생들이 앉아 있고 교수님이 칠판에 판서 중이다."></td>
<td width="50%"><img src="./assets/readme/play.webp" width="100%" alt="게임 화면. 앞자리에서 교수님 뒤통수의 곱슬머리를 보고 있고, 위에 남은 시간·뽑은 가닥·통장 잔액이 보인다."></td>
</tr>
<tr>
<td align="center"><sub>301호 강의실 문을 열고 들어가요</sub></td>
<td align="center"><sub>앞자리에서 교수님 뒤통수를 노려요</sub></td>
</tr>
</table>

## 게임 방법
1. **[수업 들어가기]**: 1인칭 시점으로 301호 강의실 문을 열고 **곧장 앞자리**에 앉습니다.
2. **앞자리 몰래 뽑기 (버티기 + 의심도)**:
   - 가닥을 잡고 위로 끝까지 당긴 채 **잠깐 버텨야** 뽑힙니다 (일반 짧게, 새치 조금 더, 황금은 1초 가까이). 중간에 놓으면 처음부터이고 교수님이 움찔합니다.
   - 분필 소리가 멈추고 `!`가 뜨면 손을 떼세요. `!` 도중에 마저 뽑아도 고개가 돌아오기 전에 손을 빼면 **아슬아슬 세이프**입니다. 가끔은 분필만 멈췄다가 다시 쓰는 페인트도 있습니다.
   - 교수님 머리 옆 `?` → `??` → `?!`가 의심도입니다. 연달아 뽑을수록 오르고, 손을 떼고 있으면 식습니다. `?!`에서 돌아보거나 황금을 뽑으면 **얼굴을 들이대고** 더 오래 감시합니다.
3. **75초 타이머 (75 → 0초) & 막판 10초 카운트다운**:
   - 남은 시간이 `20초`가 되면 스퍼트에 들어가고, 마지막 10초에는 화면 중앙 카운트다운·심장박동·벽시계 진동·BGM 가속이 몰아칩니다.
   - `10가닥+`부터 조기 협상이 가능하고, 종 치기 전 `50가닥` 완주 시 히든 루트가 열립니다.
4. **수업 종료 정산 & 누적 통장**:
   - 수업이 끝나면 **성적 협상**으로 학점을 받거나, 교수님별 **고정 매입가**로 에타에 전량 매각해 누적 통장을 불릴 수 있습니다.
   - 모은 돈으로 **쉬는 시간 상점**(희생양·질문 찬스·고급 핀셋)에서 다음 교시 아이템을 장착하고, 누적 `₩500,000`을 모으면 **휴학 엔딩**에 도달합니다.

## 도전장 · 교수님 고르기
- `?challenge=48&grade=A%2B&t=61.4` : 친구 도전장 배너 및 승패 비교
- `?prof=hothead|crybaby|wig` : 교수님 성향 지정 플레이

## 직접 띄우기
```bash
python serve.py              # http://localhost:8780
python serve.py 8780 --lan   # 같은 와이파이의 아이패드·폰에서 열기
```
저장소 그대로가 GitHub Pages 사이트예요. 빌드 과정 없이 Three.js와 ZzFX만 써요.

## 쓴 것과 라이선스
- Three.js r170 (`vendor/LICENSE-three.txt`, MIT License)
- ZzFX v1.4.0 (`vendor/LICENSE-zzfx.txt`, MIT License)
- UI Bubble Pop (`assets/LICENSE-cc0.txt`, CC0 1.0 Public Domain)
- "Fluffing a Duck" by Kevin MacLeod (`assets/LICENSE-bgm.txt`, CC BY 4.0)
- Noto Sans KR · Black Han Sans · Teko (`fonts/OFL-*.txt`, SIL Open Font License 1.1)
