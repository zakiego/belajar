// A made-up shop page. Real HTML repeats its tags and class names over and over, and so does this.

const products = [
  ["Linen shirt", 39],
  ["Wool socks", 12],
  ["Canvas tote", 24],
  ["Rain jacket", 89],
  ["Leather belt", 35],
  ["Cotton tee", 18],
  ["Denim jeans", 64],
  ["Knit beanie", 16],
  ["Suede boots", 120],
  ["Silk scarf", 45],
  ["Chino shorts", 32],
  ["Hooded sweater", 58],
] as const;

export function shopPage(rounds = 3) {
  const items: string[] = [];
  for (let r = 0; r < rounds; r++) {
    products.forEach(([name, price], k) => {
      const id = r * products.length + k + 1;
      items.push(
        `    <li class="product-card">
      <a class="product-link" href="/products/${id}">
        <img class="product-image" src="/img/${id}.jpg" alt="${name}" loading="lazy" />
        <h3 class="product-name">${name}</h3>
        <p class="product-price">$${price + r * 5}.00</p>
      </a>
      <button class="add-to-cart" data-id="${id}">Add to cart</button>
    </li>`,
      );
    });
  }
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Shop</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <ul class="product-grid">
${items.join("\n")}
  </ul>
</body>
</html>
`;
}

export const EXAMPLE = `<li class="item">Apples</li>
<li class="item">Bananas</li>
<li class="item">Cherries</li>
<li class="item">Dates</li>`;
