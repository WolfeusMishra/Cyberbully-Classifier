# Cyberbully Classifier

A self-contained machine-learning application for reviewing short English messages for patterns associated with cyberbullying. The downloadable HTML file contains the trained model, interface and inference code. It runs locally without a server, Python, an account or an internet connection.

## Download and run

1. Open the [latest release](https://github.com/OnlineAnuragMishra/Cyberbully-Classifier/releases/latest).
2. Download **app.html** from the release assets.
3. Open the file in a current Chrome, Edge, Firefox or Safari browser.
4. Enter a message and select **Analyze text**. Ctrl/⌘ + Enter also analyzes it.

The release includes a SHA-256 checksum. The same application is available as [app.html](app.html) in the repository. On mobile, download and open the file in a browser that supports local HTML files. Some mobile file viewers do not execute JavaScript.

## What the result means

The model reports a cyberbullying score, a review signal, category scores and influential terms. The categories are age, ethnicity, gender, religion, other cyberbullying and not cyberbullying. The review threshold is 0.73. Unrecognized input can return an insufficient-text result.

Scores are uncalibrated estimates. Sarcasm, reclaimed language, quotations and identity terms can cause mistakes. The model can reflect dataset bias and may perform differently on other populations or platforms. Use human review and context for moderation decisions. Avoid using scores to make decisions about a person.

## Privacy

Text is processed in page memory. The app makes no network requests, has no analytics and does not save submissions. Clearing the input resets the displayed result. Browser extensions or the operating system may have their own data practices.

## Model and evaluation

The model is a six-class, L2-regularized logistic regression trained on word and word-pair TF-IDF features. The binary score sums the five cyberbullying class scores. The threshold was selected on a validation split using macro binary F1.

The training source is the [cyberbullying tweets CSV](https://github.com/OnlineAnuragMishra/Projects/blob/d8b0a0d2850583c2073deae4db57216d84982669/CYBERBULLY%20TWEET%20CLASSIFIER/cyberbullying_tweets.csv) from the original Projects repository, pinned to a specific revision. Raw messages are not bundled here. Dataset rights remain with their respective owners. Review the source terms before redistributing data or deploying the model.

Duplicate normalized messages were grouped before splitting. Groups with conflicting labels were excluded. The seeded, stratified split contains 30,259 training, 6,482 validation and 6,491 test messages. On 6,468 covered test messages, six-class accuracy was 84.8% and binary F1 was 93.4%. 23 test messages had no recognized features and were excluded from these metrics. See [evaluation.json](model/evaluation.json) for counts and additional metrics.

## Development

Node.js 18 or newer is needed only to build or retrain.

```sh
node scripts/build.js
node scripts/build.js --check
```

To retrain from the pinned source, run the following commands. Training downloads the source CSV and may take a few minutes.

```sh
node scripts/train.js
node scripts/build.js
```

For a local CSV with the same column names, use `node scripts/train.js --data path/to/file.csv`. The trainer writes the model and evaluation report into `model/`. Review results and data rights before publishing a retrained model.

For browser verification, install the development-only Playwright package and browsers, then run the check.

```sh
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium firefox webkit
node scripts/browser-check.js
```

The release workflow checks the packaged app in Chromium, Firefox and WebKit. If the hosted Linux WebKit runner rejects a file URL, it checks the same HTML inline. Chromium and Firefox must open the local file directly. Bump the version in `package.json` and update the version in `src/app.template.html` before merging a new release to main.

## Train the next model

[Open the v2 English training notebook in Google Colab](https://colab.research.google.com/github/WolfeusMishra/Cyberbully-Classifier/blob/main/notebooks/cyberbully_v2_colab.ipynb). Upload all eight supplied ZIPs to the Drive folder shown at the top of the notebook. It also loads the original tweet dataset. The notebook deduplicates normalized text across sources, maps a positive source label to a human-review flag, caps the merged set at 120,000 messages, checkpoints to Drive, evaluates on a held-out test split and exports a quantized ONNX bundle.

The supplied collection is listed on Kaggle under [CC BY 4.0](https://www.kaggle.com/datasets/saurabhshahane/cyberbullying-dataset) and acknowledges Elsafoury’s [Mendeley Data collection](https://data.mendeley.com/datasets/jf4pzyvnpj/1). The label merge treats the joined sources as a broad abuse and aggression review signal. A flagged message is not necessarily cyberbullying. The raw ZIPs are not stored in this repository. Review attribution requirements before sharing trained weights.

Training creates model files. The browser-app integration and release come after we review the results.

## Repository layout

- `app.html` — ready-to-run application
- `src/` — interface and shared inference source
- `model/` — trained parameters and evaluation report
- `scripts/` — training, build and browser verification
- `.github/workflows/` — verification and release automation
