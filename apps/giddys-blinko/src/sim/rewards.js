/**
 * What a chest gives. Each reward has a label (shown by the view) and an apply()
 * that changes the world using only the world's seeded random numbers.
 * To add one: add its id to CONFIG.chest.outcomes and a matching entry here.
 */
(function (GB) {
  'use strict';

  GB.rewards = {
    balls: {
      label: '+ Balls',
      apply(world, chest) {
        const n = GB.CONFIG.chest.ballCount;
        for (let i = 0; i < n; i++) {
          const vx = world.rng.between(-110, 110), vy = world.rng.between(-280, -160);
          world.spawnBall(chest.x + (i - (n - 1) / 2) * 7, chest.y - 24 - (i % 3) * 9, vx, vy, 'chest');   // spread out so they never start stacked
        }
      },
    },

    coins: {
      label: '+ Coins',
      apply(world, chest) {
        for (let i = 0; i < GB.CONFIG.chest.coinCount; i++) {
          const vx = world.rng.between(-90, 90), vy = world.rng.between(-260, -150);
          world.spawnCoin(chest.x + (i - 2) * 10, chest.y - 20, vx, vy, world.pickCoinKind());   // spread out so they never start stacked
        }
      },
    },

    sheep: {
      label: 'Sheep!',
      apply(world, chest) { world.spawnSheep(chest); },
    },

    card: {
      label: '+ Card',
      apply(world, chest) {
        const vx = world.rng.between(-60, 60), vy = world.rng.between(-250, -170);
        world.spawnCard(chest.x, chest.y - 20, vx, vy, world.pickCardKind());
      },
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
