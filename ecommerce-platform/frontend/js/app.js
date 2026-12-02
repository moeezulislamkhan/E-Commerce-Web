async function checkHealth() {
  const status = document.querySelector("#health-status");

  try {
    const response = await fetch("/api/health");
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const health = await response.json();
    status.textContent = `API status: ${health.status}`;
  } catch (error) {
    status.textContent = "API status: unavailable";
  }
}

checkHealth();
