// Run with: node --test scripts/test_boardgame_groups.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const initSqlJs = require('../sqljs/sql-wasm.js');

async function appFixture(t) {
  const SQL = await initSqlJs({ locateFile: file => path.join(__dirname, '../sqljs', file) });
  const db = new SQL.Database();
  t.after(() => db.close());
  db.run(`
    CREATE TABLE boardgame_groups (id TEXT, name TEXT, relationship TEXT, representative_collection_id INTEGER);
    CREATE TABLE boardgame_group_members (group_id TEXT, collection_id INTEGER, position INTEGER);
    INSERT INTO boardgame_groups VALUES
      ('system-one', 'Shared name', 'system', 101),
      ('system-two', 'Shared name', 'system', 201),
      ('family', 'Family', 'family', 301);
    INSERT INTO boardgame_group_members VALUES
      ('system-one', 101, 0), ('system-one', 102, 1),
      ('system-two', 201, 0), ('system-two', 202, 1),
      ('family', 301, 0), ('family', 302, 1);
  `);
  const context = vm.createContext({
    console,
    document: { addEventListener() {} },
    fetch: () => new Promise(() => {}),
    testDb: db,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../app-sqlite.js'), 'utf8'), context);
  vm.runInContext(`
    db = testDb;
    allGames = [101, 102, 201, 202, 301, 302].map(collection_id => ({
      id: 10, collection_id, name: 'Same BGG game, distinct copy'
    }));
    loadBoardgameGroups();
  `, context);
  return {
    db,
    run: code => JSON.parse(JSON.stringify(vm.runInContext(code, context))),
  };
}

test('normalized memberships collapse systems and families and identify exact copies', async t => {
  const app = await appFixture(t);
  assert.deepEqual(app.run('collapseBoardgameGroupsForDisplay(allGames).map(game => game.collection_id)'),
    [101, 201, 301]);
  assert.deepEqual(app.run('getCollapsibleBoardgameGroup(allGames[1]).memberIds'), ['101', '102']);
  assert.deepEqual(app.run('getCollapsibleBoardgameGroup(allGames[4]).memberIds'), ['301', '302']);
});

test('a search matching only a non-representative member never hides that game', async t => {
  const app = await appFixture(t);
  assert.deepEqual(app.run('collapseBoardgameGroupsForDisplay([allGames[1]]).map(game => game.collection_id)'), [102]);
  assert.deepEqual(app.run('collapseBoardgameGroupsForDisplay([])'), []);
});

test('same-name groups stay independent and renaming preserves expanded group identity', async t => {
  const app = await appFixture(t);
  app.run("expandedBoardgameGroups.add('system-one'); null");
  app.db.run("UPDATE boardgame_groups SET name = 'Renamed' WHERE id = 'system-one'");
  assert.deepEqual(app.run(`loadBoardgameGroups(); ({
    name: getCollapsibleBoardgameGroup(allGames[0]).name,
    expanded: expandedBoardgameGroups.has(getCollapsibleBoardgameGroup(allGames[0]).id),
    otherExpanded: expandedBoardgameGroups.has(getCollapsibleBoardgameGroup(allGames[2]).id),
    visibleCopies: collapseBoardgameGroupsForDisplay(allGames).map(game => game.collection_id)
  })`), { name: 'Renamed', expanded: true, otherExpanded: false, visibleCopies: [101, 201, 301] });
});
