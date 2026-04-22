let data = [];
let realData = [];
let currentCategory = '';
let numericalColumnName = '';
let columnSequence = [];
let hierarchytxt = '';
let root;
let count = 0;
let totalLevels = 0;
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

const margin = { top: 20, right: 50, bottom: 20, left: 50 };

const customColors = [
    "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd",
    "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf",
    "#aec7e8", "#ffbb78", "#98df8a", "#ff9896", "#c5b0d5",
    "#c49c94", "#f7b6d2", "#c7c7c7", "#dbdb8d", "#9edae5",
    "#f5b7a7", "#d5a6bd"
];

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

async function determineColumnSequence(csvData, sortedColumns) {
    const parsedData = d3.csvParse(csvData);
    const hierarchy = buildHierarchy1(parsedData, sortedColumns);
    const indentedHierarchy = storeIndentedHierarchy(hierarchy);

    hierarchytxt = indentedHierarchy;

    return {
        columnSequence: sortedColumns,
        indentedHierarchy: indentedHierarchy
    };
}

function buildHierarchy1(data, columns) {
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

function storeIndentedHierarchy(node, level = 0) {
    let result = '';
    Object.keys(node).forEach(key => {
        result += ' '.repeat(level * 4) + key + '\n';
        result += storeIndentedHierarchy(node[key], level + 1);
    });
    return result;
}

function populateClustersDropdown(values) {
    const dropdown = document.getElementById("drillDownDropdown");
    const inputField = document.getElementById("sequenceInput");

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

        populateClustersDropdown(PRESET_HIERARCHIES);
        document.getElementById("sequenceInput").value = PRESET_HIERARCHIES[0];
        document.getElementById("numericalColumnInput").value = PRESET_NUMERICAL_COLUMN;

        await setHierarchy();
        renderCurrentTreemapView();
    } catch (error) {
        console.error("Error loading preset CSV:", error);
        alert("Failed to load preset study data.");
    }
}

async function handleImport() {
    alert("File import is disabled for this study version. A preset dataset is loaded automatically.");
}

async function setHierarchy() {
    const inputValue = document.getElementById('sequenceInput').value;
    const sortedColumns = inputValue.split(',').map(item => item.trim());

    const result = await determineColumnSequence(globalCsvData, sortedColumns);
    columnSequence = result.columnSequence;
    totalLevels = columnSequence.length;

    numericalColumnName = document.getElementById('numericalColumnInput').value.trim();

    processData(globalCsvData);

    count = 0;
    currentCategory = columnSequence[0];
}

function processData(csvData) {
    try {
        data = d3.csvParse(csvData, function (d) {
            const reorderedRow = {};
            columnSequence.forEach(column => {
                reorderedRow[column] = d[column];
            });
            reorderedRow[numericalColumnName] = d[numericalColumnName];
            return reorderedRow;
        });

        if (!data || data.length === 0) {
            throw new Error("CSV data is empty or invalid.");
        }

        realData = [...data];
        populateDropdown();
    } catch (error) {
        console.error("Error processing CSV data:", error);
        alert("Error processing CSV data: " + error.message);
    }
}

function populateDropdown() {
    const dropdown = document.getElementById('categorySelect');
    dropdown.innerHTML = '';

    columnSequence.forEach(column => {
        const option = document.createElement('option');
        option.value = column;
        option.text = column;
        dropdown.appendChild(option);
    });

    dropdown.selectedIndex = count;
    document.querySelector('.dropdown-container').style.display = 'block';
}

function createTreeDiagram(root) {
    d3.select("#my_treeStructure svg").selectAll("*").remove();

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
        .enter().append("line")
        .attr("class", "link")
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y)
        .style("stroke", "#ccc")
        .style("stroke-width", "2px");

    const node = treesvg.selectAll(".node")
        .data(nodes.filter(d => d.depth !== 0))
        .enter().append("g")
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
            } else {
                return d.data.color;
            }
        })
        .style("stroke", d => d.data.highlight ? "black" : "none")
        .style("stroke-width", d => d.data.highlight ? 2 : 0);
}

function renderTreemap() {
    d3.select("#my_dataviz").selectAll("*").remove();

    const margin = { top: 10, right: 10, bottom: 10, left: 150 };
    const treemapWidth = 800;
    const treemapHeight = 600;
    const legendWidth = 200;
    const legendHeight = 600;

    const svg = d3.select("#my_dataviz")
        .append("svg")
        .attr("width", treemapWidth + legendWidth + margin.left + margin.right)
        .attr("height", Math.max(treemapHeight, legendHeight) + margin.top + margin.bottom)
        .append("g")
        .attr("transform", `translate(${margin.left}, ${margin.top})`);

    const hierarchyData = buildHierarchy(data, currentCategory, numericalColumnName);

    const root = d3.hierarchy(hierarchyData)
        .sum(d => d.value);

    const colorScale = d3.scaleOrdinal(customColors);

    d3.treemap()
        .size([treemapWidth, treemapHeight])
        .padding(4)
        .round(true)(root);

    const leavesWithValues = root.leaves().filter(node => node.value > 0);

    const tooltip = d3.select("#tooltip");

    svg.selectAll("rect")
        .data(leavesWithValues)
        .join("rect")
        .attr("x", d => d.x0)
        .attr("y", d => d.y0)
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0))
        .style("stroke", "black")
        .style("fill", d => {
            let current = d;
            while (current.depth > 1) current = current.parent;
            return colorScale(current.data.name);
        })
        .on("mouseover", function (event, d) {
            tooltip.transition()
                .duration(200)
                .style("opacity", 0.9);
            tooltip.html(`<strong>Name:</strong> ${d.data.name}<br><strong>Value:</strong> ${d.value.toFixed(2)}`)
                .style("left", (event.pageX + 10) + "px")
                .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", function () {
            tooltip.transition()
                .duration(500)
                .style("opacity", 0);
        });

    svg.selectAll("text")
        .data(leavesWithValues)
        .join("text")
        .attr("x", d => d.x0 + 5)
        .attr("y", d => d.y0 + 5)
        .text(d => d.data.name)
        .attr("font-size", d => {
            const width = d.x1 - d.x0;
            const height = d.y1 - d.y0;
            const maxFontSize = Math.min(width, height) / 4;
            return Math.min(maxFontSize, 22);
        })
        .attr("fill", "white")
        .attr("text-anchor", "start")
        .attr("alignment-baseline", "hanging")
        .each(function (d) {
            const text = d3.select(this);
            let bbox = this.getBBox();
            const width = d.x1 - d.x0;
            const height = d.y1 - d.y0;

            while (bbox.width > width || bbox.height > height) {
                const currentFontSize = parseInt(text.style("font-size"));
                if (currentFontSize > 4) {
                    text.style("font-size", (currentFontSize - 1) + "px");
                    bbox = this.getBBox();
                } else {
                    break;
                }
            }
        });

    const legend = svg.append("g")
        .attr("class", "legend")
        .attr("transform", `translate(${treemapWidth}, 0)`);

    const legendItems = colorScale.domain();
    const legendRectSize = 18;
    const legendSpacing = 4;

    legend.selectAll(".legend-item")
        .data(legendItems)
        .enter().append("g")
        .attr("class", "legend-item")
        .attr("transform", (d, i) => `translate(0, ${i * (legendRectSize + legendSpacing)})`);

    legend.selectAll(".legend-item")
        .append("rect")
        .attr("x", 0)
        .attr("width", legendRectSize)
        .attr("height", legendRectSize)
        .style("fill", colorScale);

    legend.selectAll(".legend-item")
        .append("text")
        .attr("x", legendRectSize + legendSpacing)
        .attr("y", legendRectSize / 2)
        .attr("dy", "0.35em")
        .text(d => d);
}

function buildHierarchy(csv, category, numericalColumn) {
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

function renderCurrentTreemapView() {
    populateDropdown();

    const dropdown = document.getElementById('categorySelect');
    dropdown.selectedIndex = count;
    currentCategory = dropdown.value;

    renderTreemap();
    createLevelPyramid(totalLevels, count + 1);

    const treeData = parseToTree(hierarchytxt);
    root = { name: "Root", children: transformData(treeData, Infinity, count) };
    createTreeDiagram(root);
}

document.addEventListener("DOMContentLoaded", async () => {
    document.getElementById('categorySelect').addEventListener('change', function () {
        currentCategory = this.value;
        count = this.selectedIndex;
        renderCurrentTreemapView();
    });

    document.getElementById('importButton').addEventListener('click', handleImport);

    document.getElementById('drillDownDropdown').addEventListener('change', async function () {
        document.getElementById('sequenceInput').value = this.value;
        await setHierarchy();
        renderCurrentTreemapView();
    });

    await loadPresetData();
});