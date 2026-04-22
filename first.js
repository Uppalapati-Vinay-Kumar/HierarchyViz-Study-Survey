let data = [];
let realData = [];
let drillDownPath = [];
let colorMapping = new Map();
let count = 0;
let totalLevels = 0;
let columnSequence = [];
let root;
let globalCsvData = null;

const PRESET_HIERARCHIES = [
    "Region, Country, City",
    "Category, Subcategory, Product"
];
const PRESET_NUMERICAL_COLUMN = "Revenue";

const PRESET_CSV_DATA = `Region,Country,City,Category,Subcategory,Product,Revenue
North America,USA,New York,Technology,Phones,iPhone,520.5
North America,USA,Los Angeles,Technology,Laptops,MacBook,340.2
North America,Canada,Toronto,Furniture,Chairs,Office Chair,210.8
North America,Canada,Vancouver,Furniture,Tables,Dining Table,185.4
Europe,Germany,Berlin,Technology,Phones,Samsung Galaxy,390.6
Europe,Germany,Munich,Office Supplies,Paper,Printer Paper,145.3
Europe,France,Paris,Furniture,Chairs,Ergonomic Chair,275.9
Europe,France,Lyon,Office Supplies,Binders,Ring Binder,120.7
Asia,Japan,Tokyo,Technology,Laptops,Dell XPS,610.4
Asia,Japan,Osaka,Furniture,Tables,Coffee Table,198.6
Asia,China,Beijing,Office Supplies,Storage,File Cabinet,265.1
Asia,China,Shanghai,Technology,Phones,Xiaomi Phone,455.8
South America,Brazil,Sao Paulo,Furniture,Chairs,Desk Chair,230.5
South America,Brazil,Rio de Janeiro,Technology,Laptops,HP Laptop,310.9
South America,Argentina,Buenos Aires,Office Supplies,Paper,Notebook Paper,135.2
South America,Argentina,Cordoba,Furniture,Tables,Study Table,175.6
Oceania,Australia,Sydney,Technology,Phones,Google Pixel,402.3
Oceania,Australia,Melbourne,Office Supplies,Binders,Document Binder,118.4`;

const customColors = [
    "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd",
    "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf",
    "#aec7e8", "#ffbb78", "#98df8a", "#ff9896", "#c5b0d5",
    "#c49c94", "#f7b6d2", "#c7c7c7", "#dbdb8d", "#9edae5",
    "#f5b7a7", "#d5a6bd"
];

let hierarchytxt = '';

function parseToTree(input) {
    const lines = input.trim().split('\n');
    const root = {};
    const stack = [{ node: root, indent: -1 }];

    lines.forEach(line => {
        const indent = line.search(/\S/);
        const nodeName = line.trim();
        const newNode = {};

        while (stack.length && stack[stack.length - 1].indent >= indent) {
            stack.pop();
        }

        const parent = stack[stack.length - 1].node;
        parent[nodeName] = newNode;
        stack.push({ node: newNode, indent: indent });
    });

    return root;
}

function transformData(data, depth, highlightDepth = -1) {
    const transform = (obj, currentDepth) => {
        if (currentDepth > depth) return [];

        return Object.keys(obj).map(key => {
            const children = transform(obj[key], currentDepth + 1);
            return {
                name: key,
                children: children.length ? children : null,
                highlight: currentDepth === highlightDepth - 1
            };
        });
    };

    return Object.keys(data).map(key => ({
        name: key,
        children: transform(data[key], 0),
        highlight: highlightDepth === 0
    }));
}

const margin = { top: 20, right: 50, bottom: 20, left: 50 };

async function determineColumnSequence(csvData, sortedColumns) {
    const parsedData = d3.csvParse(csvData);
    const hierarchy = buildHierarchy(parsedData, sortedColumns);
    const indentedHierarchy = storeIndentedHierarchy(hierarchy);
    hierarchytxt = indentedHierarchy;

    return {
        columnSequence: sortedColumns,
        indentedHierarchy: indentedHierarchy
    };
}

function buildHierarchy(data, columns) {
    const root = {};

    data.forEach(row => {
        let currentNode = root;

        columns.forEach(col => {
            const value = row[col];
            if (!currentNode[value]) {
                currentNode[value] = {};
            }
            currentNode = currentNode[value];
        });
    });

    return root;
}

function buildHierarchy1(csv, category, numericalColumn) {
    const root = { name: "root", children: [] };

    csv.forEach(row => {
        const value = +row[numericalColumn];
        let currentNode = root;

        columnSequence.forEach(col => {
            if (col === category) {
                const nodeName = row[col];
                let childNode = currentNode.children.find(child => child.name === nodeName);

                if (!childNode) {
                    childNode = { name: nodeName, value: 0 };
                    currentNode.children.push(childNode);
                }

                childNode.value += value;
            } else {
                const nodeName = row[col];
                let childNode = currentNode.children.find(child => child.name === nodeName);

                if (!childNode) {
                    childNode = { name: nodeName, children: [] };
                    currentNode.children.push(childNode);
                }

                currentNode = childNode;
            }
        });
    });

    return root;
}

function storeIndentedHierarchy(node, level = 0) {
    let result = '';

    Object.keys(node).forEach(key => {
        result += ' '.repeat(level * 4) + key + '\n';
        result += storeIndentedHierarchy(node[key], level + 1);
    });

    return result;
}

function populateDropdown(values) {
    const dropdown = document.getElementById("drillDownDropdown");
    const inputField = document.getElementById("drillDownSequenceInput");

    dropdown.innerHTML = "";

    values.forEach(value => {
        const option = document.createElement("option");
        option.textContent = value;
        option.value = value;
        dropdown.appendChild(option);
    });

    if (values.length > 0) {
        dropdown.value = values[0];
        inputField.value = values[0];
    }

    dropdown.onchange = function () {
        inputField.value = dropdown.value;
    };
}

async function loadPresetData() {
    try {
        globalCsvData = PRESET_CSV_DATA;

        populateDropdown(PRESET_HIERARCHIES);
        document.getElementById("drillDownSequenceInput").value = PRESET_HIERARCHIES[0];
        document.getElementById("numericalColumnInput").value = PRESET_NUMERICAL_COLUMN;

        await setHierarchy();
        renderCurrentHierarchy();
    } catch (error) {
        console.error("Error loading preset CSV:", error);
        alert("Failed to load preset study data.");
    }
}

async function handleImport() {
    alert("File import is disabled for this study version. A preset dataset is loaded automatically.");
}

async function setHierarchy() {
    const inputValue = document.getElementById('drillDownSequenceInput').value;
    const sortedColumns = inputValue.split(',').map(item => item.trim());

    const result = await determineColumnSequence(globalCsvData, sortedColumns);
    columnSequence = result.columnSequence;

    processData(globalCsvData);

    count = 0;
    drillDownPath = [];
}

function processData(csvData) {
    data = d3.csvParse(csvData);
    realData = [...data];
}

function createLevelPyramid(totalLevels, currentLevel) {
    const pyramidSvg = d3.select("#pyramidSvg");
    const width = 200;
    const height = 150;
    const margin = { top: 20, right: 20, bottom: 20, left: 20 };

    pyramidSvg.attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom);

    pyramidSvg.selectAll("*").remove();

    const segmentHeight = height / totalLevels;

    for (let i = 0; i < totalLevels; i++) {
        const yOffset = (totalLevels - i - 1) * segmentHeight;
        const levelWidth = width * ((totalLevels - i) / totalLevels);

        pyramidSvg.append("rect")
            .attr("x", (width - levelWidth) / 2 + margin.left)
            .attr("y", yOffset + margin.top)
            .attr("width", levelWidth)
            .attr("height", segmentHeight)
            .attr("fill", currentLevel === totalLevels - i ? "black" : "white")
            .attr("stroke", "black");

        pyramidSvg.append("text")
            .attr("x", width / 2 + margin.left)
            .attr("y", yOffset + margin.top + segmentHeight / 2)
            .attr("dy", "0.35em")
            .attr("text-anchor", "middle")
            .style("fill", "green")
            .style("font-weight", currentLevel === totalLevels - i ? "bold" : "normal")
            .text(`${totalLevels - i}`);
    }
}

function renderCurrentHierarchy() {
    const drillDownSequenceInput = d3.select("#drillDownSequenceInput").property("value");
    const numericalColumnInput = d3.select("#numericalColumnInput").property("value");

    if (!drillDownSequenceInput || !numericalColumnInput) {
        return;
    }

    const drillDownSequence = drillDownSequenceInput.split(',').map(d => d.trim());
    const numericalColumn = numericalColumnInput.trim();
    totalLevels = drillDownSequence.length;

    colorMapping.clear();
    const topLevel = drillDownSequence[0];
    const topCategories = Array.from(new Set(data.map(d => d[topLevel])));
    const localColorScale = d3.scaleOrdinal(customColors).domain(topCategories);

    topCategories.forEach(category => {
        colorMapping.set(category, localColorScale(category));
    });

    const dropdown = d3.select("#levelDropdown");
    dropdown.selectAll("option").remove();

    drillDownSequence.forEach((level, index) => {
        dropdown.append("option")
            .attr("value", index)
            .property("selected", index === count)
            .text(level);
    });

    const treeData = parseToTree(hierarchytxt);
    root = { name: "Root", children: transformData(treeData, Infinity, count) };
    createTreeDiagram(root);
    createLevelPyramid(totalLevels, count + 1);
    createBarChart(realData, drillDownSequence, numericalColumn, drillDownPath);
}

function createTreeDiagram(root) {
    d3.select("#treeSvg").selectAll("*").remove();

    const hierarchy = d3.hierarchy(root, d => d.children);
    const treeLayout = d3.tree()
        .nodeSize([15, 45])
        .separation((a, b) => a.parent === b.parent ? 1 : 1.2);

    treeLayout(hierarchy);

    const nodes = hierarchy.descendants();
    const xExtent = d3.extent(nodes, d => d.x);
    const yExtent = d3.extent(nodes, d => d.y);

    const svgWidth = xExtent[1] - xExtent[0] + 200;
    const svgHeight = yExtent[1] - yExtent[0] + 100;

    const treesvg = d3.select("#treeSvg")
        .attr("width", svgWidth)
        .attr("height", svgHeight)
        .append("g")
        .attr("transform", `translate(${margin.left - xExtent[0]}, ${margin.top})`);

    const treeColorScale = d3.scaleOrdinal(customColors);

    if (hierarchy.children) {
        hierarchy.children.forEach((child, i) => {
            const color = treeColorScale(i);
            colorNodes(child, color);
        });
    }

    function colorNodes(node, color) {
        node.data.color = color;
        if (node.children) {
            node.children.forEach(child => colorNodes(child, color));
        }
    }

    treesvg.selectAll(".link")
        .data(hierarchy.links().filter(d => d.source.depth !== 0))
        .enter()
        .append("line")
        .attr("class", "link")
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y)
        .style("stroke", "#ccc")
        .style("stroke-width", "2px");

    const node = treesvg.selectAll(".node")
        .data(nodes.filter(d => d.depth !== 0))
        .enter()
        .append("g")
        .attr("class", d => "node" + (d.children ? " node--internal" : " node--leaf"))
        .attr("transform", d => `translate(${d.x}, ${d.y})`)
        .on("mouseover", function (event, d) {
            d3.select("#tooltip").transition()
                .duration(200)
                .style("opacity", 0.9);
            d3.select("#tooltip").html(d.data.name)
                .style("left", (event.pageX + 5) + "px")
                .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", function () {
            d3.select("#tooltip").transition()
                .duration(500)
                .style("opacity", 0);
        });

    node.append("circle")
        .attr("r", d => d.data.highlight ? 10 : 6.5)
        .style("fill", d => {
            if (d.data.highlight) {
                const color = d3.color(d.data.color);
                color.brighter(0.5);
                return color;
            }
            return d.data.color;
        })
        .style("stroke", d => d.data.highlight ? "black" : "none")
        .style("stroke-width", d => d.data.highlight ? 2 : 0);
}

function flattenHierarchy(data) {
    const flattenedData = [];

    function recurse(node, parentName = '', parentColor = null) {
        if (node.value !== undefined) {
            flattenedData.push({
                name: parentName ? `${parentName} -> ${node.name}` : node.name,
                value: node.value,
                color: parentColor
            });
        }

        if (node.children) {
            node.children.forEach(child => {
                const childColor = parentColor || colorMapping.get(child.name.split(' > ')[0]);
                recurse(child, node.name, childColor);
            });
        }
    }

    recurse(data);
    return flattenedData;
}

function createColorMapping(data, topLevelCategory) {
    const topLevelCategories = Array.from(new Set(data.map(d => d[topLevelCategory])));
    const localColorScale = d3.scaleOrdinal(customColors).domain(topLevelCategories);
    const topLevelColorMap = new Map();

    topLevelCategories.forEach(category => {
        topLevelColorMap.set(category, localColorScale(category));
    });

    return topLevelColorMap;
}

function createBarChart(data, drillDownSequence, numericalColumn, drillDownPath) {
    const barsvg = d3.select("#newBarGraph");
    let width = 1250;
    let height = 500;
    const margin = { top: 50, right: 150, bottom: 150, left: 200 };

    barsvg.attr("width", width).attr("height", height);
    barsvg.selectAll("*").remove();

    const currentLevelIndex = drillDownPath.length;
    const currentCategoricalColumn = drillDownSequence[currentLevelIndex];
    const hierarchyData = buildHierarchy1(data, currentCategoricalColumn, numericalColumn);

    const topLevelCategory = drillDownSequence[0];
    colorMapping = createColorMapping(data, topLevelCategory);
    const flattenedData = flattenHierarchy(hierarchyData);

    const barCount = flattenedData.length;

    if (barCount > 25) {
        width = 40 * barCount;
        barsvg.attr("width", width).attr("height", height);
    }

    const x = d3.scaleBand()
        .domain(flattenedData.map((d, index) => `${d.name}-${index}`))
        .range([margin.left, width - margin.right])
        .padding(0.05);

    const y = d3.scaleLinear()
        .domain([0, d3.max(flattenedData, d => d.value)])
        .nice()
        .range([height - margin.bottom, margin.top]);

    const tooltip = d3.select("#tooltip");

    barsvg.append("g")
        .selectAll("rect")
        .data(flattenedData)
        .join("rect")
        .attr("x", (d, index) => x(`${d.name}-${index}`))
        .attr("y", d => y(d.value))
        .attr("height", d => y(0) - y(d.value))
        .attr("width", x.bandwidth())
        .attr("fill", d => d.color)
        .on("mouseover", (event, d) => {
            tooltip.transition()
                .duration(200)
                .style("opacity", 0.9);
            tooltip.html(`Category: ${d.name}<br>Value: ${d.value.toFixed(2)}`)
                .style("left", (event.pageX + 5) + "px")
                .style("top", (event.pageY - 28) + "px");
        })
        .on("mousemove", (event) => {
            tooltip.style("left", (event.pageX + 5) + "px")
                .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", () => {
            tooltip.transition()
                .duration(500)
                .style("opacity", 0);
        });

    barsvg.append("g")
        .call(d3.axisLeft(y))
        .attr("transform", `translate(${margin.left},0)`)
        .style("font-size", "22px");

    barsvg.append("g")
        .call(d3.axisBottom(x).tickFormat((d) => {
            const match = d.match(/^(.*?)->\s*(.*?)-/);
            return match ? match[2] : d;
        }))
        .attr("transform", `translate(0,${height - margin.bottom})`)
        .selectAll("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -10)
        .attr("y", 0)
        .attr("dy", "0.35em")
        .style("text-anchor", "end")
        .style("font-size", "22px");

    barsvg.append("text")
        .attr("class", "x label")
        .attr("text-anchor", "end")
        .attr("x", width)
        .attr("y", height - margin.bottom + 20)
        .attr("dy", "1em")
        .style("font-size", "26px")
        .text(currentCategoricalColumn.replace(/-\d+$/, ""));

    barsvg.append("text")
        .attr("class", "y label")
        .attr("text-anchor", "end")
        .attr("x", -margin.top)
        .attr("y", margin.top)
        .attr("dy", "1em")
        .attr("transform", "rotate(-90)")
        .style("font-size", "22px")
        .text(numericalColumn);
}

document.addEventListener("DOMContentLoaded", async () => {
    document.getElementById("drillDownDropdown").addEventListener("change", async function () {
        document.getElementById("drillDownSequenceInput").value = this.value;
        await setHierarchy();
        renderCurrentHierarchy();
    });

    document.getElementById("updateChartButton").addEventListener("click", () => {
        count = 0;
        drillDownPath = [];
        renderCurrentHierarchy();
    });

    document.getElementById("levelDropdown").addEventListener("change", function () {
        const selectedLevelIndex = +this.value;
        const drillDownSequence = d3.select("#drillDownSequenceInput").property("value").split(',').map(d => d.trim());

        count = selectedLevelIndex;
        drillDownPath = [];

        for (let i = 0; i < selectedLevelIndex; i++) {
            drillDownPath.push({ column: drillDownSequence[i] });
        }

        renderCurrentHierarchy();
    });

    document.getElementById("drillDownButton").addEventListener("click", () => {
        const drillDownSequence = d3.select("#drillDownSequenceInput").property("value").split(',').map(d => d.trim());

        const currentLevelIndex = drillDownPath.length;
        if (currentLevelIndex < drillDownSequence.length - 1) {
            count += 1;
            const currentCategoricalColumn = drillDownSequence[currentLevelIndex];
            drillDownPath.push({ column: currentCategoricalColumn });
            renderCurrentHierarchy();
        }
    });

    document.getElementById("drillUpButton").addEventListener("click", () => {
        if (count > 0) {
            count -= 1;
            drillDownPath.pop();
            renderCurrentHierarchy();
        }
    });

    await loadPresetData();
});