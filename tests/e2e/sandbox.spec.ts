import { expect, test, type Locator } from '@playwright/test';

async function replaceEditorCode(playground: Locator, newCode: string) {
  const editorContent = playground.locator('.cm-content');
  await editorContent.click();
  await editorContent.press('ControlOrMeta+a');
  await editorContent.press('Backspace');
  await editorContent.page().keyboard.insertText(newCode);
}

test.describe('JavaScript チュートリアル 隔離実行サンドボックス E2E', () => {
  test('トップページ（末尾スラッシュなし含む）から各章へのボタン遷移が404にならない', async ({
    page,
  }) => {
    await page.goto('/js-tutorial');
    await page.getByRole('link', { name: '第1章から始める' }).click();
    await expect(page).toHaveURL(/\/js-tutorial\/lessons\/01-intro\/?$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('1. はじめに');

    await page.goto('/js-tutorial');
    await page.getByRole('link', { name: 'DOM操作から試す' }).click();
    await expect(page).toHaveURL(/\/js-tutorial\/lessons\/07-dom-basics\/?$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('7. DOM操作の基本');
  });

  test('第1章: コンソール実行・編集・alert擬似表示・リセット復元が動作する', async ({ page }) => {
    await page.goto('/js-tutorial/lessons/01-intro/');

    const firstPg = page.locator('[data-pg-root]').first();
    await firstPg.scrollIntoViewIfNeeded();
    await expect(firstPg.locator('.cm-content')).toBeVisible();

    // 初期コードをそのまま実行
    await firstPg.locator('[data-pg-run]').click();
    const consoleBox = firstPg.locator('[data-pg-console]');
    await expect(consoleBox).toContainText('こんにちは、JavaScript！');
    await expect(consoleBox).toContainText('名前: 太郎 年齢: 18');

    // コードを編集して alert と独自ログを実行
    await replaceEditorCode(
      firstPg,
      'console.log("編集後の出力");\nalert("アラート確認");',
    );
    await firstPg.locator('[data-pg-run]').click();
    await expect(consoleBox).toContainText('編集後の出力');
    await expect(consoleBox.locator('[data-log-level="alert"]')).toContainText('アラート確認');

    // リセットボタンで元のコードへ戻る
    await firstPg.locator('[data-pg-reset]').click();
    await expect(consoleBox).toContainText('「実行」ボタン');
    await firstPg.locator('[data-pg-run]').click();
    await expect(consoleBox).toContainText('こんにちは、JavaScript！');
  });

  test('第3章: 1段目・2段目のインデントがMDXに削られずそのまま表示される', async ({ page }) => {
    await page.goto('/js-tutorial/lessons/03-conditionals/');

    const nestedPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '複数条件と入れ子の if' });
    await nestedPg.scrollIntoViewIfNeeded();
    await expect(nestedPg.locator('.cm-content')).toBeVisible();

    const text = await nestedPg.locator('.cm-content').innerText();
    expect(text).toContain('\n  console.log("送料無料になります！");');
    expect(text).toContain('\n    console.log("さらに 500 円クーポンも付きます！");');
  });

  test('第4章: 無限ループ(ログあり/なし両方)が安全に中断されエラーが表示される', async ({ page }) => {
    await page.goto('/js-tutorial/lessons/04-loops/');

    const infinitePg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '無限ループ防止の体験' });
    await infinitePg.scrollIntoViewIfNeeded();
    await expect(infinitePg.locator('.cm-content')).toBeVisible();

    // ログなし無限ループ
    await infinitePg.locator('[data-pg-run]').click();
    await expect(infinitePg.locator('[data-log-level="error"]')).toContainText(
      '無限ループの可能性があります',
      { timeout: 10_000 },
    );

    // ログ出力つき無限ループ（300件省略の後にも必ずエラーが表示されること）
    await replaceEditorCode(infinitePg, 'while (true) {\n  console.log("output");\n}');
    await infinitePg.locator('[data-pg-run]').scrollIntoViewIfNeeded();
    await infinitePg.locator('[data-pg-run]').click();
    await expect(infinitePg.locator('[data-log-level="system"]')).toContainText(
      '300件以降のログを省略しました',
      { timeout: 10_000 },
    );
    await expect(infinitePg.locator('[data-log-level="error"]')).toContainText(
      '無限ループの可能性があります',
      { timeout: 10_000 },
    );
  });

  test('隔離検証: 親DOMアクセス・localStorage・外部fetchがすべて遮断される', async ({ page }) => {
    await page.goto('/js-tutorial/lessons/01-intro/');
    const pg = page.locator('[data-pg-root]').first();
    await pg.scrollIntoViewIfNeeded();
    await expect(pg.locator('.cm-content')).toBeVisible();

    const probeCode = [
      'try {',
      '  void window.parent.document.title;',
      '  console.log("PARENT_DOM_LEAK");',
      '} catch (e) {',
      '  console.log("PARENT_DOM_BLOCKED");',
      '}',
      'try {',
      '  window.localStorage.setItem("k", "v");',
      '  console.log("STORAGE_LEAK");',
      '} catch (e) {',
      '  console.log("STORAGE_BLOCKED");',
      '}',
      'fetch("https://example.com/")',
      '  .then(() => console.log("FETCH_LEAK"))',
      '  .catch(() => console.log("FETCH_BLOCKED"));',
    ].join('\n');

    await replaceEditorCode(pg, probeCode);
    await pg.locator('[data-pg-run]').scrollIntoViewIfNeeded();
    await pg.locator('[data-pg-run]').click();

    const consoleBox = pg.locator('[data-pg-console]');
    await expect(consoleBox).toContainText('PARENT_DOM_BLOCKED');
    await expect(consoleBox).toContainText('STORAGE_BLOCKED');
    await expect(consoleBox).toContainText('FETCH_BLOCKED');
    await expect(consoleBox).not.toContainText('LEAK');
  });

  test('第8章: DOMモードで初期プレビュー表示→実行→iframe内クリックイベントとタブ切替が動作する', async ({
    page,
  }) => {
    await page.goto('/js-tutorial/lessons/08-events/');

    const pg = page.locator('[data-pg-root][data-pg-mode="dom"]').first();
    await pg.scrollIntoViewIfNeeded();
    await expect(pg.locator('.cm-content')).toBeVisible();

    // 初期状態は sandbox=""（スクリプト無効）のプレビュー
    const initialIframe = pg.locator('iframe');
    await expect(initialIframe).toHaveAttribute('sandbox', '');
    await expect(pg.frameLocator('iframe').locator('#status')).toHaveText('まだ押されていません');

    // タブ切替（HTML → JS）
    await pg.getByRole('tab', { name: 'HTML' }).click();
    await expect(pg.locator('.cm-content')).toContainText('id="action-btn"');
    await pg.getByRole('tab', { name: 'JS' }).click();

    // 実行して iframe 内ボタンをクリック（srcdoc 内のスクリプト初期化完了を待って操作）
    await pg.locator('[data-pg-run]').click();
    await expect(pg.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
    await pg.locator('[data-pg-preview]').scrollIntoViewIfNeeded();

    const frame = pg.frameLocator('iframe');
    await expect(async () => {
      if ((await frame.locator('#status').textContent()) === 'まだ押されていません') {
        await frame.locator('#action-btn').click();
      }
      await expect(frame.locator('#status')).toHaveText('ボタンが 1 回押されました！', {
        timeout: 300,
      });
    }).toPass({ timeout: 5_000 });

    await frame.locator('#action-btn').click();
    await expect(frame.locator('#status')).toHaveText('ボタンが 2 回押されました！');
    await expect(pg.locator('[data-pg-console]')).toContainText('クリック回数: 2');
  });

  test('第9章: Canvas 描画が隔離環境内でエラーなく動作する', async ({ page }) => {
    await page.goto('/js-tutorial/lessons/09-canvas/');

    const canvasPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: 'Canvas に四角・円・文字を描いてみよう' });
    await canvasPg.scrollIntoViewIfNeeded();
    await expect(canvasPg.locator('.cm-content')).toBeVisible();

    await canvasPg.locator('[data-pg-run]').click();
    await expect(canvasPg.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
    await expect(canvasPg.frameLocator('iframe').locator('#screen')).toBeVisible();
    await expect(canvasPg.locator('[data-log-level="error"]')).toHaveCount(0);
  });

  test('第10章: ミニカウンターアプリが隔離環境内で動作する', async ({ page }) => {
    await page.goto('/js-tutorial/lessons/10-mini-app/');

    const counterPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: 'ミニカウンターアプリ' });
    await counterPg.scrollIntoViewIfNeeded();
    await expect(counterPg.locator('.cm-content')).toBeVisible();

    await counterPg.locator('[data-pg-run]').click();
    await expect(counterPg.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
    await counterPg.locator('[data-pg-preview]').scrollIntoViewIfNeeded();
    const frame = counterPg.frameLocator('iframe');
    await expect(frame.locator('#hint')).toHaveText('ちょうど 0 です');
    await frame.locator('#inc-btn').click();
    await expect(frame.locator('#count')).toHaveText('1');
    await frame.locator('#inc-btn').click();
    await expect(frame.locator('#count')).toHaveText('2');
    await expect(frame.locator('#hint')).toHaveText('プラスの値です');

    await frame.locator('#reset-btn').click();
    await expect(frame.locator('#count')).toHaveText('0');
  });

  test('新規追加サンプル（第2章型変換・第8章キーイベント・第10章Canvasミニゲーム）がエラーなく動作する', async ({
    page,
  }) => {
    // 第2章: 型変換
    await page.goto('/js-tutorial/lessons/02-variables/');
    const convertPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '文字列と数値の + と型変換' });
    await convertPg.scrollIntoViewIfNeeded();
    await expect(convertPg.locator('.cm-content')).toBeVisible();
    await convertPg.locator('[data-pg-run]').click();
    await expect(convertPg.locator('[data-pg-console]')).toContainText('"10" + 5 = 105');
    await expect(convertPg.locator('[data-pg-console]')).toContainText('Number("10") + 5 = 15');
    await expect(convertPg.locator('[data-log-level="error"]')).toHaveCount(0);

    // 第8章: keydown と event.key
    await page.goto('/js-tutorial/lessons/08-events/');
    const keyPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '押されたキーを event.key で読み取る' });
    await keyPg.scrollIntoViewIfNeeded();
    await expect(keyPg.locator('.cm-content')).toBeVisible();
    await keyPg.locator('[data-pg-run]').click();
    const keyFrame = keyPg.frameLocator('iframe');
    await keyFrame.locator('#key-input').click();
    await keyFrame.locator('#key-input').press('Enter');
    await expect(keyFrame.locator('#key-info')).toHaveText('押されたキー: Enter');
    await expect(keyPg.locator('[data-log-level="error"]')).toHaveCount(0);

    // 第10章: Canvas まと当てミニゲーム
    await page.goto('/js-tutorial/lessons/10-mini-app/');
    const gamePg = page
      .locator('[data-pg-root]')
      .filter({ hasText: 'Canvas まと当てミニゲーム' });
    await gamePg.scrollIntoViewIfNeeded();
    await expect(gamePg.locator('.cm-content')).toBeVisible();
    await gamePg.locator('[data-pg-run]').click();
    const gameFrame = gamePg.frameLocator('iframe');
    await expect(gameFrame.locator('#target-game')).toBeVisible();
    await expect(gameFrame.locator('#game-score')).toHaveText('スコア: 0');
    await gameFrame.locator('#game-reset').click();
    await expect(gameFrame.locator('#game-msg')).toContainText('リセットしました');
    await expect(gamePg.locator('[data-log-level="error"]')).toHaveCount(0);
  });

  test('たとえ対応サンプル（第5章自販機・手順書・部屋 / 第6章ロッカー・カード）がエラーなく動作する', async ({
    page,
  }) => {
    // 第5章: 自販機・手順書・リビングと個室
    await page.goto('/js-tutorial/lessons/05-functions/');

    const vendingPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '自動販売機を関数で作ってみよう' });
    await vendingPg.scrollIntoViewIfNeeded();
    await expect(vendingPg.locator('.cm-content')).toBeVisible();
    await vendingPg.locator('[data-pg-run]').click();
    await expect(vendingPg.locator('[data-pg-console]')).toContainText(
      '受け取ったもの: コーラ（おつり 50円）',
    );
    await expect(vendingPg.locator('[data-pg-console]')).toContainText(
      'ボタン省略時: お水（おつり 0円）',
    );
    await expect(vendingPg.locator('[data-log-level="error"]')).toHaveCount(0);

    const callbackPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '「手順書（関数）」を引数として渡してみよう' });
    await callbackPg.scrollIntoViewIfNeeded();
    await callbackPg.locator('[data-pg-run]').click();
    await expect(callbackPg.locator('[data-pg-console]')).toContainText('1回目: ★スタンプをポン！');
    await expect(callbackPg.locator('[data-log-level="error"]')).toHaveCount(0);

    const scopePg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '変数のスコープ（使える範囲）を確かめる' });
    await scopePg.scrollIntoViewIfNeeded();
    await scopePg.locator('[data-pg-run]').click();
    await expect(scopePg.locator('[data-pg-console]')).toContainText('個室の秘密の日記');
    await expect(scopePg.locator('[data-log-level="error"]')).toHaveCount(0);

    // 第6章: 番号つきロッカーとプロフィールカード
    await page.goto('/js-tutorial/lessons/06-arrays-objects/');

    const lockerPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: '番号つきロッカーで学ぶ配列' });
    await lockerPg.scrollIntoViewIfNeeded();
    await expect(lockerPg.locator('.cm-content')).toBeVisible();
    await lockerPg.locator('[data-pg-run]').click();
    await expect(lockerPg.locator('[data-pg-console]')).toContainText('0番ロッカー: 体育着');
    await expect(lockerPg.locator('[data-pg-console]')).toContainText('ロッカーの中身: タオル');
    await expect(lockerPg.locator('[data-log-level="error"]')).toHaveCount(0);

    const cardPg = page
      .locator('[data-pg-root]')
      .filter({ hasText: 'プロフィールカードで学ぶオブジェクト' });
    await cardPg.scrollIntoViewIfNeeded();
    await cardPg.locator('[data-pg-run]').click();
    await expect(cardPg.locator('[data-pg-console]')).toContainText('名前欄: あおい');
    await expect(cardPg.locator('[data-pg-console]')).toContainText('太郎さん、こんにちは！');
    await expect(cardPg.locator('[data-log-level="error"]')).toHaveCount(0);
  });
});
